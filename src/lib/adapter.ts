import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import {
  addDemoHousehold,
  createDemoStreet,
  endDemoAlert,
  getDemoSnapshot,
  resetDemoStreet,
  saveDemoVisit,
  setDemoPriority,
  startDemoAlert,
  submitDemoCheckIn,
  subscribeDemoUpdates,
} from "./demo-store";
import type {
  AddHouseholdInput,
  AlertKind,
  CreateStreetInput,
  CreateStreetResult,
  DataMode,
  StreetSnapshot,
} from "./types";
import { getErrorMessage } from "./client";

let modePromise: Promise<DataMode> | null = null;

/** Ask the server whether shared Supabase mode is available. Falls back to demo mode. */
export function getDataMode(): Promise<DataMode> {
  if (!modePromise) {
    modePromise = fetch("/api/config", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return "demo" as const;
        const payload = (await response.json()) as { mode?: string };
        return payload.mode === "supabase" ? ("supabase" as const) : ("demo" as const);
      })
      .catch(() => "demo" as const);
  }
  return modePromise;
}

async function postJson<T>(path: string, body: unknown = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }

  const payload = (await response.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!response.ok) {
    throw new Error(payload?.error || "Something went wrong. Please try again.");
  }
  return (payload ?? {}) as T;
}

export async function fetchStreetSnapshot(mode: DataMode, joinCode: string): Promise<StreetSnapshot | null> {
  if (mode === "demo") return getDemoSnapshot(joinCode);

  let response: Response;
  try {
    response = await fetch(`/api/streets/${encodeURIComponent(joinCode)}`, { cache: "no-store" });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }
  if (response.status === 404) return null;

  const payload = (await response.json().catch(() => null)) as
    | { snapshot?: StreetSnapshot; error?: string }
    | null;
  if (!response.ok) throw new Error(payload?.error || "We couldn't load this street right now.");
  if (!payload?.snapshot) throw new Error("The server returned an empty street.");
  return payload.snapshot;
}

export async function createStreet(mode: DataMode, input: CreateStreetInput): Promise<CreateStreetResult> {
  if (mode === "demo") return createDemoStreet(input);
  return postJson<CreateStreetResult>("/api/streets", input);
}

export async function addHousehold(mode: DataMode, joinCode: string, input: AddHouseholdInput): Promise<string> {
  if (mode === "demo") return addDemoHousehold(joinCode, input);
  const result = await postJson<{ householdId: string }>(
    `/api/streets/${encodeURIComponent(joinCode)}/households`,
    input,
  );
  return result.householdId;
}

export async function submitCheckIn(
  mode: DataMode,
  joinCode: string,
  input: { householdId: string; status: "safe" | "needs_help"; needs: string[]; message: string },
): Promise<void> {
  if (mode === "demo") {
    submitDemoCheckIn(joinCode, input);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/check-ins`, input);
}

export async function startAlert(mode: DataMode, joinCode: string, kind: AlertKind): Promise<void> {
  if (mode === "demo") {
    startDemoAlert(joinCode, { kind });
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/alerts`, { kind });
}

export async function endAlert(mode: DataMode, joinCode: string): Promise<void> {
  if (mode === "demo") {
    endDemoAlert(joinCode);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/alerts/end`);
}

export async function setPriority(
  mode: DataMode,
  joinCode: string,
  householdId: string,
  priority: boolean,
): Promise<void> {
  if (mode === "demo") {
    setDemoPriority(joinCode, { householdId, priority });
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/priority`, { householdId, priority });
}

export async function saveVisit(
  mode: DataMode,
  joinCode: string,
  input: { householdId: string; volunteerName: string; status: "assigned" | "visited"; note: string },
): Promise<void> {
  if (mode === "demo") {
    saveDemoVisit(joinCode, input);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/visits`, input);
}

export async function resetDemo(mode: DataMode, joinCode: string): Promise<void> {
  if (mode === "demo") {
    resetDemoStreet(joinCode);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/reset-demo`);
}

/**
 * Subscribe to a lightweight refresh signal for a street.
 * Demo mode uses BroadcastChannel; shared mode uses Supabase Realtime Broadcast.
 */
export function subscribeStreetChanges(
  mode: DataMode,
  streetId: string,
  onChange: () => void,
): () => void {
  if (mode === "demo") return subscribeDemoUpdates(streetId, onChange);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || typeof window === "undefined") return () => undefined;

  let client: SupabaseClient;
  let channel: RealtimeChannel;
  try {
    client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 5 } },
    });
    channel = client
      .channel(`street:${streetId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "refresh" }, () => onChange())
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("Live updates are reconnecting. Data still refreshes on each action and when you return to the tab.");
        }
      });
  } catch (error) {
    console.warn("Live updates could not start.", getErrorMessage(error));
    return () => undefined;
  }

  return () => {
    void client.removeChannel(channel);
  };
}
