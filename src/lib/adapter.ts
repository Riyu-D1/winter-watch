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
import { ApiRequestError, getErrorMessage } from "./client";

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

interface ApiErrorPayload {
  error?: string;
  code?: string;
  heldBy?: string;
  retryAfterSeconds?: number;
}

/** Turn a failed API response into an ApiRequestError with friendly text and details. */
export async function apiResponseError(response: Response): Promise<ApiRequestError> {
  const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
  const fallback =
    response.status === 429
      ? "Too many requests from this device. Please wait a few minutes and try again."
      : "Something went wrong. Please try again.";
  return new ApiRequestError(payload?.error || fallback, response.status, {
    code: payload?.code,
    heldBy: payload?.heldBy,
    retryAfterSeconds: payload?.retryAfterSeconds,
  });
}

async function postJson<T>(path: string, body: unknown = {}, pin?: string | null): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (pin) headers["x-coordinator-pin"] = pin;

  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }

  if (!response.ok) throw await apiResponseError(response);
  const payload = (await response.json().catch(() => null)) as T | null;
  return (payload ?? {}) as T;
}

/**
 * Fetch a street snapshot. Passing the coordinator PIN unlocks coordinator
 * notes and full-precision coordinates; everyone else gets the public view.
 */
export async function fetchStreetSnapshot(
  mode: DataMode,
  joinCode: string,
  pin?: string | null,
): Promise<StreetSnapshot | null> {
  if (mode === "demo") return getDemoSnapshot(joinCode, pin);

  const headers: Record<string, string> = {};
  if (pin) headers["x-coordinator-pin"] = pin;

  let response: Response;
  try {
    response = await fetch(`/api/streets/${encodeURIComponent(joinCode)}`, { cache: "no-store", headers });
  } catch {
    throw new Error("We couldn't reach the server. Check your connection and try again.");
  }
  if (response.status === 404) return null;
  if (!response.ok) throw await apiResponseError(response);

  const payload = (await response.json().catch(() => null)) as
    | { snapshot?: StreetSnapshot; error?: string }
    | null;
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

/** Coordinator only: the PIN travels on the x-coordinator-pin header. */
export async function startAlert(
  mode: DataMode,
  joinCode: string,
  kind: AlertKind,
  pin?: string | null,
): Promise<void> {
  if (mode === "demo") {
    startDemoAlert(joinCode, { kind }, pin);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/alerts`, { kind }, pin);
}

/** Coordinator only. */
export async function endAlert(mode: DataMode, joinCode: string, pin?: string | null): Promise<void> {
  if (mode === "demo") {
    endDemoAlert(joinCode, pin);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/alerts/end`, {}, pin);
}

/** Coordinator only. */
export async function setPriority(
  mode: DataMode,
  joinCode: string,
  householdId: string,
  priority: boolean,
  pin?: string | null,
): Promise<void> {
  if (mode === "demo") {
    setDemoPriority(joinCode, { householdId, priority }, pin);
    return;
  }
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/priority`, { householdId, priority }, pin);
}

/**
 * Assign or complete a visit. Volunteers call this without a PIN. The
 * coordinator passes `asCoordinator` and the PIN, which allows reassigning a
 * visit that already belongs to another volunteer.
 */
export async function saveVisit(
  mode: DataMode,
  joinCode: string,
  input: { householdId: string; volunteerName: string; status: "assigned" | "visited"; note: string },
  options: { pin?: string | null; asCoordinator?: boolean } = {},
): Promise<void> {
  if (mode === "demo") {
    saveDemoVisit(joinCode, input, options.asCoordinator ? options.pin : undefined);
    return;
  }
  const body = options.asCoordinator ? { ...input, assignedByCoordinator: true } : input;
  await postJson(`/api/streets/${encodeURIComponent(joinCode)}/visits`, body, options.asCoordinator ? options.pin : undefined);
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
