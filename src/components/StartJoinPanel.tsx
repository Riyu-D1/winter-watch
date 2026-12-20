"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, LoaderCircle, MapPin, Play, Plus } from "lucide-react";
import { createStreet, getDataMode } from "@/lib/adapter";
import { getErrorMessage } from "@/lib/client";
import { stashNewStreetPin } from "@/lib/client-storage";
import type { DataMode } from "@/lib/types";
import { isValidJoinCode, normaliseJoinCode } from "@/lib/validation";

type OpenPanel = "join" | "start" | null;

export function StartJoinPanel() {
  const router = useRouter();
  const [mode, setMode] = useState<DataMode | null>(null);
  const [panel, setPanel] = useState<OpenPanel>(null);
  const [joinCode, setJoinCode] = useState("");
  const [streetName, setStreetName] = useState("");
  const [area, setArea] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const joinInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void getDataMode().then((result) => {
      if (active) setMode(result);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (panel === "join") joinInputRef.current?.focus();
    if (panel === "start") nameInputRef.current?.focus();
  }, [panel]);

  function open(next: Exclude<OpenPanel, null>) {
    setError(null);
    setPanel((current) => (current === next ? null : next));
  }

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const code = normaliseJoinCode(joinCode);
    if (!isValidJoinCode(code)) {
      setError("Enter the code from your street link. It looks like ELM-DEMO.");
      return;
    }
    router.push(`/s/${encodeURIComponent(code)}`);
  }

  async function handleStart(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (mode === null) {
      setError("Still checking how streets are saved. Try again in a moment.");
      return;
    }
    setPending(true);
    try {
      const result = await createStreet(mode, { name: streetName, area });
      // The PIN is shown once on the coordinator page in this tab. Nothing else stores it.
      stashNewStreetPin(result.joinCode, result.coordinatorPin);
      router.push(`/s/${encodeURIComponent(result.joinCode)}/coordinator?welcome=1`);
    } catch (caught) {
      setError(getErrorMessage(caught, "We couldn't create your street. Please try again."));
      setPending(false);
    }
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => open("join")}
          aria-expanded={panel === "join"}
          aria-controls="join-street-panel"
          className="btn btn-primary btn-lg"
        >
          <KeyRound aria-hidden="true" className="h-5 w-5" />
          Join my street
        </button>
        <button
          type="button"
          onClick={() => open("start")}
          aria-expanded={panel === "start"}
          aria-controls="start-street-panel"
          className="btn btn-secondary btn-lg"
        >
          <Plus aria-hidden="true" className="h-5 w-5" />
          Start a street
        </button>
        <Link href="/s/ELM-DEMO" className="text-link inline-flex min-h-12 items-center gap-1.5 px-2 text-[0.95rem]">
          <Play aria-hidden="true" className="h-4 w-4 fill-current" />
          Or explore the demo street
        </Link>
      </div>

      {panel === "join" ? (
        <form
          id="join-street-panel"
          onSubmit={handleJoin}
          className="panel mt-4 p-5 sm:p-6"
          aria-label="Join your street"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold">Join your street</h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                Enter the code a neighbour or coordinator shared with you.
              </p>
            </div>
            <button type="button" onClick={() => setPanel(null)} className="btn btn-ghost btn-sm px-3">
              Close
            </button>
          </div>
          <label htmlFor="join-code" className="mt-4 block text-sm font-bold text-ink">
            Street join code
          </label>
          <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
            <input
              ref={joinInputRef}
              id="join-code"
              name="joinCode"
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              placeholder="ELM-DEMO"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={24}
              className="field font-extrabold uppercase tracking-[0.04em]"
              aria-describedby="join-code-help"
              aria-invalid={error ? true : undefined}
            />
            <button type="submit" className="btn btn-primary shrink-0">
              Go to my street
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
          <p id="join-code-help" className="mt-2 text-[13px] font-semibold text-muted">
            No code?{" "}
            <Link href="/s/ELM-DEMO" className="text-link">
              Open the demo street
            </Link>{" "}
            to see how it works.
          </p>
          {error ? (
            <p role="alert" className="mt-3 rounded-[10px] bg-help-soft px-3.5 py-2.5 text-sm font-bold text-help">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}

      {panel === "start" ? (
        <form
          id="start-street-panel"
          onSubmit={handleStart}
          className="panel mt-4 p-5 sm:p-6"
          aria-label="Start a street"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold">Start a street</h2>
              <p className="mt-1 text-sm leading-6 text-muted">
                Set up a private check-in page, live coordinator map and volunteer list for your neighbours. We&apos;ll
                show you a 6-digit coordinator PIN once, so have something to write it down with.
              </p>
            </div>
            <button type="button" onClick={() => setPanel(null)} className="btn btn-ghost btn-sm px-3">
              Close
            </button>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="street-name" className="block text-sm font-bold text-ink">
                Street name
              </label>
              <input
                ref={nameInputRef}
                id="street-name"
                name="streetName"
                value={streetName}
                onChange={(event) => setStreetName(event.target.value)}
                placeholder="e.g. Oak Road"
                autoComplete="off"
                maxLength={60}
                required
                className="field mt-2"
              />
            </div>
            <div>
              <label htmlFor="street-area" className="block text-sm font-bold text-ink">
                Area or town
              </label>
              <input
                id="street-area"
                name="area"
                value={area}
                onChange={(event) => setArea(event.target.value)}
                placeholder="e.g. Leeds"
                autoComplete="address-level2"
                maxLength={60}
                required
                className="field mt-2"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p id="start-mode-help" className="flex items-start gap-2 text-[13px] font-semibold leading-5 text-muted">
              <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue" />
              {mode === null
                ? "Checking how streets are saved…"
                : mode === "supabase"
                  ? "Shared mode: saved to Supabase and live for everyone with the link."
                  : "Demo mode: saved in this browser and synced live between tabs on this device."}
            </p>
            <button type="submit" disabled={pending || mode === null} className="btn btn-primary shrink-0">
              {pending ? <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
              {pending ? "Creating street…" : "Create my street"}
            </button>
          </div>
          {error ? (
            <p role="alert" className="mt-3 rounded-[10px] bg-help-soft px-3.5 py-2.5 text-sm font-bold text-help">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
