"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  BellOff,
  BellRing,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  HandHeart,
  Home,
  KeyRound,
  LoaderCircle,
  Lock,
  Map as MapIcon,
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Snowflake,
  Star,
  ThermometerSnowflake,
  UserCheck,
  UserPlus,
  UserRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/DemoBanner";
import { HouseholdMap } from "@/components/HouseholdMap";
import { LiveUpdated } from "@/components/LiveUpdated";
import { SiteFooter } from "@/components/SiteFooter";
import { StreetStateView } from "@/components/StreetStateView";
import { endAlert, fetchStreetSnapshot, getDataMode, resetDemo, saveVisit, setPriority, startAlert } from "@/lib/adapter";
import { ApiRequestError, getErrorMessage } from "@/lib/client";
import { forgetRememberedPin, readRememberedPin, rememberPin, takeNewStreetPin } from "@/lib/client-storage";
import { DEMO_PIN } from "@/lib/demo-seed";
import {
  ALERT_META,
  STATUS_META,
  countStatuses,
  formatAlertTitle,
  getHouseholdState,
  isSafeCheckInBeforeAlert,
  needsVisit,
  sortHouseholdsForCoordinator,
} from "@/lib/status";
import type { AlertKind, DataMode, Household, HouseholdState, StreetSnapshot } from "@/lib/types";
import { ALERT_KINDS, HOUSEHOLD_STATES } from "@/lib/types";
import { useStreetData } from "@/lib/useStreetData";

const ALERT_ICONS: Record<AlertKind, LucideIcon> = {
  cold_snap: ThermometerSnowflake,
  snow: Snowflake,
  power_cut: Zap,
};

const STATUS_ICONS: Record<HouseholdState, LucideIcon> = {
  safe: ShieldCheck,
  needs_help: HandHeart,
  not_checked_in: UserRound,
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "just now";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

type PinState =
  | { phase: "checking" }
  | { phase: "locked" }
  | { phase: "set"; pin: string; remembered: boolean; fresh: string | null };

export default function CoordinatorPage() {
  const params = useParams<{ joinCode: string }>();
  const joinCode = decodeURIComponent(String(params.joinCode ?? ""));

  const [pinState, setPinState] = useState<PinState>({ phase: "checking" });
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;
    // A PIN handed over from "Start a street" in this tab is shown once, then forgotten here.
    const fresh = takeNewStreetPin(joinCode);
    if (fresh) {
      setPinState({ phase: "set", pin: fresh, remembered: false, fresh });
      return;
    }
    const saved = readRememberedPin(joinCode);
    setPinState(saved ? { phase: "set", pin: saved, remembered: true, fresh: null } : { phase: "locked" });
  }, [joinCode]);

  const pin = pinState.phase === "set" ? pinState.pin : null;
  const { mode, snapshot, status, error, refreshError, refresh, refreshing, lastUpdatedAt } = useStreetData(joinCode, {
    pin,
    enabled: pinState.phase !== "checking",
  });

  async function handleUnlock(candidate: string, remember: boolean): Promise<string | null> {
    let check;
    try {
      const currentMode = await getDataMode();
      check = await fetchStreetSnapshot(currentMode, joinCode, candidate);
    } catch (caught) {
      return getErrorMessage(caught, "We couldn't check that PIN. Please try again.");
    }
    if (!check) return "That street link is not valid. Check the address and try again.";
    if (!check.unlocked) return "That PIN is not right for this street. Check the six digits and try again.";
    if (remember) rememberPin(joinCode, candidate);
    else forgetRememberedPin(joinCode);
    setGateNotice(null);
    setPinState({ phase: "set", pin: candidate, remembered: remember, fresh: null });
    // Dashboard is much taller than the PIN gate; without this the browser's
    // scroll anchoring can land the coordinator near the footer on unlock.
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior }));
    return null;
  }

  function handlePinRejected(message: string) {
    forgetRememberedPin(joinCode);
    setGateNotice(message);
    setPinState({ phase: "locked" });
  }

  function handleForgetDevice() {
    forgetRememberedPin(joinCode);
    setPinState((current) => (current.phase === "set" ? { ...current, remembered: false } : current));
  }

  function handleRememberDevice() {
    if (pinState.phase !== "set") return;
    rememberPin(joinCode, pinState.pin);
    setPinState({ ...pinState, remembered: true });
  }

  function handleLock() {
    forgetRememberedPin(joinCode);
    setGateNotice("Dashboard locked. Enter the coordinator PIN to unlock it again.");
    setPinState({ phase: "locked" });
  }

  function handleDismissFreshPin() {
    setPinState((current) => (current.phase === "set" ? { ...current, fresh: null } : current));
  }

  const showGate = pinState.phase === "locked" || (pinState.phase === "set" && snapshot !== null && !snapshot.unlocked);

  return (
    <>
      <AppHeader streetCode={snapshot?.street.joinCode ?? joinCode} activeRole="coordinator" />
      <DemoBanner mode={mode} isDemoStreet={Boolean(snapshot?.street.isDemo)} />
      {status === "loading" || mode === null ? <StreetStateView kind="loading" /> : null}
      {status === "not_found" ? <StreetStateView kind="not_found" joinCode={joinCode} /> : null}
      {status === "error" ? (
        <StreetStateView kind="error" message={error} onRetry={() => void refresh()} />
      ) : null}
      {snapshot && mode && status === "ready" && showGate ? (
        <PinGate
          joinCode={joinCode}
          streetName={snapshot.street.name}
          locked={snapshot.locked}
          isDemo={mode === "demo" || snapshot.street.isDemo}
          notice={
            gateNotice ??
            (pinState.phase === "set" && !snapshot.unlocked
              ? "The saved PIN for this street is no longer accepted. Enter it again."
              : null)
          }
          onUnlock={handleUnlock}
        />
      ) : null}
      {snapshot && mode && status === "ready" && !showGate && pinState.phase === "set" ? (
        <CoordinatorView
          key={snapshot.street.id}
          mode={mode}
          snapshot={snapshot}
          pin={pinState.pin}
          remembered={pinState.remembered}
          freshPin={pinState.fresh}
          refresh={refresh}
          refreshError={refreshError}
          refreshing={refreshing}
          lastUpdatedAt={lastUpdatedAt}
          onDismissFreshPin={handleDismissFreshPin}
          onRememberDevice={handleRememberDevice}
          onForgetDevice={handleForgetDevice}
          onLock={handleLock}
          onPinRejected={handlePinRejected}
        />
      ) : null}
      <SiteFooter minimal />
    </>
  );
}

/* ---------- PIN gate ---------- */

interface PinGateProps {
  joinCode: string;
  streetName: string;
  locked: boolean;
  isDemo: boolean;
  notice: string | null;
  onUnlock: (pin: string, remember: boolean) => Promise<string | null>;
}

function PinGate({ joinCode, streetName, locked, isDemo, notice, onUnlock }: PinGateProps) {
  const [value, setValue] = useState("");
  const [remember, setRemember] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!locked) inputRef.current?.focus();
  }, [locked]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!/^\d{6}$/.test(value)) {
      setError("Enter all six digits of the coordinator PIN.");
      return;
    }
    setPending(true);
    setError(null);
    const problem = await onUnlock(value, remember);
    if (problem) {
      setError(problem);
      setPending(false);
    }
  }

  if (locked) {
    return (
      <main id="main" className="wrap flex-1 py-10 lg:py-16">
        <section className="panel mx-auto max-w-2xl p-6 sm:p-9" aria-labelledby="locked-heading">
          <span className="grid h-14 w-14 place-items-center rounded-[12px] bg-mist text-blue" aria-hidden="true">
            <Lock className="h-7 w-7" />
          </span>
          <h1 id="locked-heading" className="mt-5 font-display text-3xl font-semibold leading-tight sm:text-4xl">
            Coordinator changes are locked on {streetName}
          </h1>
          <p className="mt-3 text-[1.02rem] leading-8 text-muted">
            This street was set up before coordinator PINs were added, so there is no PIN on record and the coordinator
            dashboard can&apos;t be unlocked. Residents can still check in and volunteers can still take visits.
          </p>
          <p className="mt-3 text-[1.02rem] leading-8 text-muted">
            To run a street with alerts, priority homes and visit reassignment, start a new street to get your own
            6-digit coordinator PIN.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/" className="btn btn-primary">
              Start a new street
            </Link>
            <Link href={`/s/${encodeURIComponent(joinCode)}`} className="btn btn-secondary">
              Go to the resident check-in
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main id="main" className="wrap flex-1 py-10 lg:py-16">
      <section className="panel mx-auto max-w-2xl p-6 sm:p-9" aria-labelledby="pin-heading">
        <span className="grid h-14 w-14 place-items-center rounded-[12px] bg-navy text-amber" aria-hidden="true">
          <KeyRound className="h-7 w-7" />
        </span>
        <h1 id="pin-heading" className="mt-5 font-display text-3xl font-semibold leading-tight sm:text-4xl">
          Enter the coordinator PIN for {streetName}
        </h1>
        <p className="mt-3 text-[1.02rem] leading-8 text-muted">
          The 6-digit PIN was shown once when the street was created. It lets the coordinator start alerts, mark
          priority homes, reassign visits and see coordinator notes. Residents and volunteers never need it.
        </p>

        {notice ? (
          <p
            role="status"
            className="mt-5 rounded-[12px] border border-line-strong bg-frost px-4 py-3 text-sm font-bold text-ink"
          >
            {notice}
          </p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6" noValidate>
          <label htmlFor="coordinator-pin" className="block text-base font-bold text-ink">
            Coordinator PIN
          </label>
          <input
            ref={inputRef}
            id="coordinator-pin"
            name="coordinatorPin"
            value={value}
            onChange={(event) => setValue(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6 digits"
            className="field mt-2 max-w-[14rem] text-center text-2xl font-extrabold tracking-[0.35em] tabular-nums"
            aria-describedby="coordinator-pin-help"
            aria-invalid={error ? true : undefined}
          />

          <label htmlFor="remember-pin" className="mt-4 flex min-h-12 cursor-pointer items-center gap-3 text-[0.95rem] font-semibold text-ink">
            <input
              id="remember-pin"
              type="checkbox"
              checked={remember}
              onChange={(event) => setRemember(event.target.checked)}
              className="h-6 w-6 shrink-0 rounded"
            />
            Remember this device, so I don&apos;t need the PIN here next time
          </label>
          <p className="text-[13px] leading-5 text-muted">
            Leave this unticked on a shared or borrowed device. You can forget the PIN at any time from the dashboard.
          </p>

          <p id="coordinator-pin-help" className="mt-3 text-sm leading-6 text-muted">
            {isDemo
              ? `Demo street: the coordinator PIN is ${DEMO_PIN} (demo only — never use this PIN for a real street).`
              : "Lost the PIN? It can't be recovered, because only a scrambled copy is stored. Start a new street to get a new PIN."}
          </p>

          {error ? (
            <p role="alert" className="mt-4 rounded-[12px] bg-help-soft px-4 py-3 text-sm font-bold text-help">
              {error}
            </p>
          ) : null}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button type="submit" disabled={pending} className="btn btn-primary btn-lg">
              {pending ? (
                <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
              ) : (
                <Lock aria-hidden="true" className="h-5 w-5" />
              )}
              {pending ? "Checking PIN…" : "Unlock dashboard"}
            </button>
            <Link href={`/s/${encodeURIComponent(joinCode)}`} className="text-link inline-flex min-h-12 items-center text-[0.95rem]">
              I&apos;m here to check in instead
            </Link>
          </div>
        </form>
      </section>
    </main>
  );
}

/* ---------- Coordinator dashboard ---------- */

interface CoordinatorViewProps {
  mode: DataMode;
  snapshot: StreetSnapshot;
  pin: string;
  remembered: boolean;
  freshPin: string | null;
  refresh: () => Promise<void>;
  refreshError: string | null;
  refreshing: boolean;
  lastUpdatedAt: number | null;
  onDismissFreshPin: () => void;
  onRememberDevice: () => void;
  onForgetDevice: () => void;
  onLock: () => void;
  onPinRejected: (message: string) => void;
}

function CoordinatorView({
  mode,
  snapshot,
  pin,
  remembered,
  freshPin,
  refresh,
  refreshError,
  refreshing,
  lastUpdatedAt,
  onDismissFreshPin,
  onRememberDevice,
  onForgetDevice,
  onLock,
  onPinRejected,
}: CoordinatorViewProps) {
  const code = snapshot.street.joinCode;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("welcome") === "1"
      ? { text: "Your street is ready. Share the resident link, then start an alert when you need to." }
      : null;
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [volunteerName, setVolunteerName] = useState("");
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<"idle" | "copied" | "error">("idle");
  const [copiedPin, setCopiedPin] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const shareRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const base = configured || window.location.origin;
    setOrigin(base.replace(/\/+$/, ""));
  }, []);

  useEffect(() => {
    if (copied !== "copied") return;
    const timer = window.setTimeout(() => setCopied("idle"), 6000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const activeAlert = snapshot.activeAlert;
  const sortedHouseholds = useMemo(
    () => sortHouseholdsForCoordinator(snapshot.households, activeAlert),
    [snapshot.households, activeAlert],
  );
  const counts = useMemo(() => countStatuses(snapshot.households, activeAlert), [snapshot.households, activeAlert]);
  const attention = useMemo(
    () => sortedHouseholds.filter((household) => needsVisit(household, activeAlert)),
    [sortedHouseholds, activeAlert],
  );
  const safeHomes = useMemo(
    () => sortedHouseholds.filter((household) => !needsVisit(household, activeAlert)),
    [sortedHouseholds, activeAlert],
  );
  const hasHomes = snapshot.households.length > 0;
  const residentUrl = origin ? `${origin}/s/${encodeURIComponent(code)}` : "";
  const volunteerUrl = origin ? `${origin}/s/${encodeURIComponent(code)}/volunteer` : "";

  async function run(key: string, action: () => Promise<void>, successMessage?: string): Promise<boolean> {
    if (busy) return false;
    setBusy(key);
    setActionError(null);
    try {
      await action();
      await refresh();
      if (successMessage) setNotice({ text: successMessage });
      return true;
    } catch (caught) {
      if (caught instanceof ApiRequestError && caught.status === 401) {
        onPinRejected(caught.message);
        return false;
      }
      setActionError(getErrorMessage(caught, "That change couldn't be saved. Please try again."));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function handleStartAlert(kind: AlertKind) {
    const label = ALERT_META[kind].label;
    await run(
      `alert-${kind}`,
      () => startAlert(mode, code, kind, pin),
      `${label} alert started. Neighbours will see it at the top of their check-in page and will be asked to check in again.`,
    );
  }

  async function handleEndAlert() {
    await run(
      "alert-end",
      () => endAlert(mode, code, pin),
      "Alert ended. The resident page now shows that no alert is active.",
    );
  }

  async function handleTogglePriority(household: Household) {
    const next = !household.priority;
    await run(
      `priority-${household.id}`,
      () => setPriority(mode, code, household.id, next, pin),
      next
        ? `${household.displayName} is now a priority household and will be checked first.`
        : `${household.displayName} is no longer marked as priority.`,
    );
  }

  function toggleAssignForm(household: Household) {
    if (assigningId === household.id) {
      setAssigningId(null);
      setVolunteerName("");
      return;
    }
    setAssigningId(household.id);
    setVolunteerName(household.visit?.status === "assigned" ? household.visit.volunteerName : "");
    setActionError(null);
  }

  async function handleAssign(event: FormEvent<HTMLFormElement>, household: Household) {
    event.preventDefault();
    const name = volunteerName.trim();
    if (!name) {
      setActionError("Enter the volunteer’s name before assigning the visit.");
      return;
    }
    const saved = await run(
      `assign-${household.id}`,
      () =>
        saveVisit(
          mode,
          code,
          { householdId: household.id, volunteerName: name, status: "assigned", note: "" },
          { pin, asCoordinator: true },
        ),
      `${name} is assigned to visit ${household.displayName}. The volunteer view has been updated.`,
    );
    if (saved) {
      setAssigningId(null);
      setVolunteerName("");
    }
  }

  async function handleReset() {
    const saved = await run(
      "reset",
      () => resetDemo(mode, code),
      "Demo street reset to its original 12 sample households and statuses.",
    );
    setResetOpen(false);
    if (saved) {
      setSelectedId(null);
      setAssigningId(null);
      setVolunteerName("");
    }
  }

  function selectFromMap(householdId: string) {
    setSelectedId(householdId);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      window.requestAnimationFrame(() => {
        document.getElementById(`household-${householdId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    }
  }

  async function copyResidentLink() {
    if (!residentUrl) return;
    try {
      await navigator.clipboard.writeText(residentUrl);
      setCopied("copied");
      // Once the link is copied, fold the share panel away and keep the confirmation visible.
      if (shareRef.current) shareRef.current.open = false;
    } catch {
      setCopied("error");
    }
  }

  async function copyPin() {
    if (!freshPin) return;
    try {
      await navigator.clipboard.writeText(freshPin);
      setCopiedPin(true);
    } catch {
      setCopiedPin(false);
    }
  }

  const counterCards: { state: HouseholdState; count: number; hint: string }[] = [
    { state: "safe", count: counts.safe, hint: activeAlert ? "Safe since this alert" : "Checked in and okay" },
    { state: "needs_help", count: counts.needsHelp, hint: "Asked for support" },
    { state: "not_checked_in", count: counts.notCheckedIn, hint: "Still to check in" },
  ];

  return (
    <main id="main" className="flex-1 py-6 lg:py-9">
      <div className="wrap">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="eyebrow">Coordinator dashboard</p>
              {snapshot.street.isDemo ? (
                <span className="tag bg-amber-soft text-amber-deep ring-1 ring-amber/60">Demo street</span>
              ) : null}
              <span className="inline-flex items-center gap-1.5 rounded-md bg-mist px-2 py-0.5 text-[13px] font-bold text-ink">
                <KeyRound aria-hidden="true" className="h-3.5 w-3.5 text-blue" />
                PIN unlocked
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-[2.1rem] font-semibold leading-[1.05] sm:text-[2.6rem]">
              {snapshot.street.name}
            </h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5">
                <MapPin aria-hidden="true" className="h-4 w-4 text-blue" />
                {snapshot.street.area}
              </span>
              <span>
                Join code <strong className="font-extrabold tracking-[0.04em] text-ink">{code}</strong>
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="btn btn-secondary btn-sm"
            >
              {refreshing ? (
                <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw aria-hidden="true" className="h-4 w-4" />
              )}
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            {remembered ? (
              <button type="button" onClick={onForgetDevice} className="btn btn-secondary btn-sm">
                <KeyRound aria-hidden="true" className="h-4 w-4" />
                Forget PIN on this device
              </button>
            ) : (
              <button type="button" onClick={onRememberDevice} className="btn btn-secondary btn-sm">
                <KeyRound aria-hidden="true" className="h-4 w-4" />
                Remember PIN on this device
              </button>
            )}
            <button type="button" onClick={onLock} className="btn btn-ghost btn-sm">
              <Lock aria-hidden="true" className="h-4 w-4" />
              Lock
            </button>
            {snapshot.street.isDemo ? (
              <button
                type="button"
                onClick={() => setResetOpen((open) => !open)}
                aria-expanded={resetOpen}
                disabled={busy !== null}
                className="btn btn-secondary btn-sm"
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" />
                Reset demo
              </button>
            ) : null}
          </div>
        </div>

        <LiveUpdated lastUpdatedAt={lastUpdatedAt} refreshing={refreshing} onRefresh={refresh} />

        {resetOpen ? (
          <div
            role="group"
            aria-label="Confirm demo reset"
            className="mt-4 flex flex-col gap-3 rounded-[16px] border-2 border-amber bg-amber-soft p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
          >
            <p className="text-[0.97rem] font-semibold leading-7 text-ink">
              <strong className="font-bold">Reset the demo street?</strong> This puts back the original 12 sample
              households, check-ins and visits, and clears any active alert.
            </p>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void handleReset()}
                disabled={busy !== null}
                className="btn btn-primary btn-sm"
              >
                {busy === "reset" ? (
                  <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                )}
                {busy === "reset" ? "Resetting…" : "Yes, reset demo"}
              </button>
              <button type="button" onClick={() => setResetOpen(false)} className="btn btn-secondary btn-sm">
                Cancel
              </button>
            </div>
          </div>
        ) : null}

        {freshPin ? (
          <section
            aria-labelledby="fresh-pin-heading"
            className="mt-5 rounded-[18px] border-2 border-amber bg-amber-soft p-5 sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[10px] bg-ink text-amber" aria-hidden="true">
                <KeyRound className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 id="fresh-pin-heading" className="font-display text-2xl font-semibold leading-tight">
                  Your coordinator PIN is{" "}
                  <span className="whitespace-nowrap tabular-nums tracking-[0.12em]">{freshPin}</span>
                </h2>
                <p className="mt-2 text-[0.97rem] leading-7 text-ink">
                  Write it down now. For your street&apos;s security it is shown only once and can&apos;t be recovered.
                  You&apos;ll need it to start alerts, mark priority homes, reassign visits and see coordinator notes.
                  Residents and volunteers never need it.
                </p>
                <p className="mt-1.5 text-sm leading-6 text-ink/80">
                  {snapshot.street.isDemo
                    ? "This is a demo street saved in this browser, so the PIN is kept only in this browser."
                    : "Only a scrambled copy of the PIN is stored on the server."}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button type="button" onClick={() => void copyPin()} className="btn btn-secondary btn-sm">
                    {copiedPin ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
                    {copiedPin ? "PIN copied" : "Copy PIN"}
                  </button>
                  <button type="button" onClick={onDismissFreshPin} className="btn btn-primary btn-sm">
                    I&apos;ve written it down
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 flex items-start justify-between gap-4 rounded-[14px] border border-safe/30 bg-safe-soft px-4 py-3.5 text-sm font-bold text-ink"
          >
            <span className="flex items-start gap-2.5">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-safe" />
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="inline-flex min-h-12 shrink-0 items-center rounded-[10px] px-2.5 text-[13px] font-bold text-muted hover:bg-paper hover:text-ink"
              aria-label="Dismiss message"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="mt-4 flex items-start justify-between gap-4 rounded-[14px] border border-help/30 bg-help-soft px-4 py-3.5 text-sm font-bold text-help"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="inline-flex min-h-12 shrink-0 items-center rounded-[10px] px-2.5 text-[13px] font-bold hover:bg-paper"
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {refreshError ? (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-3 rounded-[14px] border border-help/30 bg-help-soft px-4 py-3.5 text-sm font-bold text-help sm:flex-row sm:items-center sm:justify-between"
          >
            <span>Live update problem: {refreshError} The figures below may be a little out of date.</span>
            <button type="button" onClick={() => void refresh()} className="btn btn-secondary btn-sm self-start sm:self-auto">
              Refresh now
            </button>
          </div>
        ) : null}

        {/* Counts first on every screen size. */}
        <section className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4" aria-label="Household status counts">
          {counterCards.map(({ state, count, hint }) => {
            const meta = STATUS_META[state];
            const Icon = STATUS_ICONS[state];
            return (
              <div key={state} data-snow className="panel flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
                <span
                  aria-hidden="true"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white sm:h-12 sm:w-12"
                  style={{ backgroundColor: meta.color }}
                >
                  <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold leading-5 text-ink sm:text-sm">{meta.label}</p>
                  <p className="mt-0.5 hidden text-[13px] font-semibold text-muted sm:block">{hint}</p>
                </div>
                <p className={`font-display text-[2.2rem] font-semibold leading-none tabular-nums sm:text-[2.4rem] ${meta.textClass}`}>
                  {count}
                </p>
              </div>
            );
          })}
        </section>

        {/* Mobile: needs attention -> alert -> map -> share -> safe homes.
            Desktop: needs attention + safe list left, alert + map + share right. */}
        <div className="mt-5 flex flex-col gap-5 lg:mt-6 lg:grid lg:grid-cols-[1.02fr_0.98fr] lg:items-start lg:gap-6">
          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
            <section className="order-2 lg:order-none" aria-labelledby="attention-heading">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
                <div>
                  <h2 id="attention-heading" className="font-display text-2xl font-semibold">
                    Needs attention
                  </h2>
                  <p className="mt-1 text-sm font-semibold leading-6 text-muted">
                    Help requests first, then priority homes that haven&apos;t checked in, then everyone else still to
                    check in.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-0.5 text-[13px] font-bold text-ink ring-1 ring-line">
                  <span className="status-dot bg-help" aria-hidden="true" />
                  {attention.length} to check
                </span>
              </div>

              {!hasHomes ? (
                <div className="panel p-7 text-center">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-[12px] bg-mist text-blue" aria-hidden="true">
                    <Home className="h-7 w-7" />
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-semibold">No households yet</h3>
                  <p className="mx-auto mt-2 max-w-md leading-7 text-muted">
                    Share the resident link or QR code. When someone adds their home, it will appear here and on the map
                    straight away.
                  </p>
                </div>
              ) : attention.length === 0 ? (
                <div className="panel p-6 text-center sm:p-8">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-[12px] bg-safe-soft text-safe" aria-hidden="true">
                    <ShieldCheck className="h-7 w-7" />
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-semibold">Every home is accounted for</h3>
                  <p className="mx-auto mt-2 max-w-md leading-7 text-muted">
                    All {safeHomes.length} {safeHomes.length === 1 ? "household is" : "households are"} marked safe
                    {activeAlert ? " since this alert started" : ""}. If someone&apos;s situation changes, they&apos;ll
                    appear here straight away.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {attention.map((household) => (
                    <CoordinatorHouseholdCard
                      key={household.id}
                      household={household}
                      activeAlert={activeAlert}
                      selected={selectedId === household.id}
                      busy={busy}
                      assigning={assigningId === household.id}
                      volunteerName={volunteerName}
                      onVolunteerNameChange={setVolunteerName}
                      onShowOnMap={() => setSelectedId(household.id)}
                      onTogglePriority={() => void handleTogglePriority(household)}
                      onToggleAssign={() => toggleAssignForm(household)}
                      onAssign={(event) => void handleAssign(event, household)}
                    />
                  ))}
                </ul>
              )}
            </section>

            <section className="order-6 lg:order-none" aria-labelledby="safe-heading">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-1">
                <div>
                  <h2 id="safe-heading" className="font-display text-2xl font-semibold">
                    Safe and accounted for
                  </h2>
                  <p className="mt-1 text-sm font-semibold leading-6 text-muted">
                    Checked in safe{activeAlert ? " since this alert started" : ""}. You can still mark a priority home, or
                    ask a volunteer to knock.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-0.5 text-[13px] font-bold text-ink ring-1 ring-line">
                  <span className="status-dot bg-safe" aria-hidden="true" />
                  {safeHomes.length} safe
                </span>
              </div>
              {hasHomes && safeHomes.length === 0 ? (
                <p className="rounded-[14px] border border-dashed border-line-strong bg-paper px-4 py-3.5 text-sm font-semibold text-muted">
                  Nobody is marked safe yet. As neighbours check in, they&apos;ll move here from Needs attention.
                </p>
              ) : null}
              {safeHomes.length > 0 ? (
                <ul className="space-y-3">
                  {safeHomes.map((household) => (
                    <CoordinatorHouseholdCard
                      key={household.id}
                      household={household}
                      activeAlert={activeAlert}
                      selected={selectedId === household.id}
                      busy={busy}
                      assigning={assigningId === household.id}
                      volunteerName={volunteerName}
                      onVolunteerNameChange={setVolunteerName}
                      onShowOnMap={() => setSelectedId(household.id)}
                      onTogglePriority={() => void handleTogglePriority(household)}
                      onToggleAssign={() => toggleAssignForm(household)}
                      onAssign={(event) => void handleAssign(event, household)}
                    />
                  ))}
                </ul>
              ) : null}
            </section>
          </div>

          <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
            <section data-snow className="panel order-3 p-4 sm:p-6 lg:order-none" aria-labelledby="alert-heading">
              <div className="flex items-start gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-amber-soft text-amber-deep" aria-hidden="true">
                  <BellRing className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="alert-heading" className="font-display text-2xl font-semibold">
                    Street alert
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted">
                    Post what is happening so residents see it at the top of their check-in page and check in again.
                  </p>
                </div>
              </div>

              {activeAlert ? (
                <div className="mt-4 rounded-[14px] border-2 border-amber bg-amber-soft p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold leading-6 text-ink">
                        {formatAlertTitle(activeAlert.kind, snapshot.street.name)}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-ink/80">
                        Active since {formatTime(activeAlert.startedAt)} · visible to everyone on the street.
                      </p>
                    </div>
                    <span className="tag shrink-0 bg-ink text-amber">Active</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleEndAlert()}
                    disabled={busy !== null}
                    className="btn btn-secondary btn-sm mt-3"
                  >
                    {busy === "alert-end" ? (
                      <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                    ) : (
                      <BellOff aria-hidden="true" className="h-4 w-4" />
                    )}
                    {busy === "alert-end" ? "Ending alert…" : "End alert"}
                  </button>
                </div>
              ) : (
                <p className="mt-4 rounded-[14px] border border-dashed border-line-strong bg-white px-4 py-3 text-sm font-semibold text-muted">
                  No alert is active. Choose the one that matches what is happening.
                </p>
              )}

              <div className="mt-4 grid gap-2.5 sm:grid-cols-3" role="group" aria-label="Start an alert">
                {ALERT_KINDS.map((kind) => {
                  const Icon = ALERT_ICONS[kind];
                  const isActive = activeAlert?.kind === kind;
                  const isBusy = busy === `alert-${kind}`;
                  return (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => void handleStartAlert(kind)}
                      disabled={busy !== null || isActive}
                      className={`flex min-h-[60px] items-center justify-center gap-2.5 rounded-[12px] border-2 px-4 py-3 text-[0.95rem] font-extrabold transition-[background-color,border-color] duration-150 disabled:cursor-not-allowed disabled:opacity-60 ${
                        isActive
                          ? "border-amber bg-amber-soft text-ink"
                          : "border-line-strong bg-white text-ink hover:border-blue hover:bg-frost"
                      }`}
                    >
                      {isBusy ? (
                        <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin text-blue" />
                      ) : (
                        <Icon aria-hidden="true" className={`h-5 w-5 ${isActive ? "text-amber-deep" : "text-blue"}`} />
                      )}
                      <span>{isActive ? `${ALERT_META[kind].label} active` : `Start ${ALERT_META[kind].label.toLowerCase()}`}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-[13px] font-semibold leading-5 text-muted">
                Starting a new alert replaces the current one, and homes that only said safe before it started will need
                to check in again. Ending an alert keeps it in the alert history.
              </p>
            </section>

            <section data-snow className="panel order-4 overflow-hidden lg:order-none" aria-labelledby="map-heading">
              <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-4 pt-4 sm:px-6 sm:pt-5">
                <div className="flex items-start gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-mist text-blue" aria-hidden="true">
                    <MapIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 id="map-heading" className="font-display text-2xl font-semibold">
                      Street map
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted">
                      Every home is pinned by status. Pick a pin to highlight that home in the list.
                    </p>
                  </div>
                </div>
                <span className="tag bg-mist text-ink">
                  {snapshot.households.length} {snapshot.households.length === 1 ? "home" : "homes"}
                </span>
              </div>

              <div className="relative isolate z-0 border-y border-line">
                <HouseholdMap
                  households={snapshot.households}
                  activeAlert={activeAlert}
                  selectedId={selectedId}
                  onSelect={selectFromMap}
                  className="h-[340px] w-full sm:h-[420px]"
                />
              </div>

              <div className="bg-frost/70 px-4 py-4 sm:px-6">
                <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-ink" aria-label="Map legend">
                  {HOUSEHOLD_STATES.map((state) => {
                    const meta = STATUS_META[state];
                    return (
                      <li key={state} className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="grid h-6 w-6 place-items-center rounded-full text-[13px] text-white ring-2 ring-white"
                          style={{ backgroundColor: meta.color }}
                        >
                          {meta.glyph}
                        </span>
                        {meta.label}
                      </li>
                    );
                  })}
                  <li className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="grid h-6 w-6 place-items-center rounded-full bg-amber text-[13px] text-ink ring-2 ring-white"
                    >
                      ★
                    </span>
                    Priority household
                  </li>
                </ul>
                <p className="mt-2.5 text-[13px] font-semibold leading-5 text-muted">
                  Map tiles come from OpenStreetMap. The household lists on this page have the same information, so you
                  can still run the check-in if the map tiles don&apos;t load.
                </p>
              </div>
            </section>

            <section className="order-5 lg:order-none" aria-labelledby="share-heading">
              <details ref={shareRef} className="group panel overflow-hidden">
                <summary className="flex min-h-[64px] cursor-pointer list-none items-center gap-3.5 p-4 hover:bg-frost sm:p-5 [&::-webkit-details-marker]:hidden">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-mist text-blue" aria-hidden="true">
                    <QrCode className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span id="share-heading" className="block font-display text-xl font-semibold leading-tight text-ink">
                      Share the resident check-in
                    </span>
                    <span className="mt-0.5 block text-sm font-semibold leading-6 text-muted">
                      Link, QR code and printable poster. No app and no login for neighbours.
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-blue">
                    <span className="group-open:hidden">Open</span>
                    <span className="hidden group-open:inline">Close</span>
                    <ChevronDown aria-hidden="true" className="h-5 w-5 transition-transform duration-150 group-open:rotate-180" />
                  </span>
                </summary>

                <div className="border-t border-line p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="mx-auto shrink-0 rounded-[12px] border border-line bg-white p-3 sm:mx-0">
                      {residentUrl ? (
                        <QRCodeSVG
                          value={residentUrl}
                          size={152}
                          level="M"
                          marginSize={2}
                          bgColor="#ffffff"
                          fgColor="#0f2740"
                          title={`QR code for the ${snapshot.street.name} resident check-in page`}
                        />
                      ) : (
                        <div className="skeleton h-[152px] w-[152px]" aria-label="Preparing QR code" role="status" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <label htmlFor="resident-link" className="block text-sm font-bold text-ink">
                        Resident link
                      </label>
                      <input
                        id="resident-link"
                        readOnly
                        value={residentUrl}
                        onFocus={(event) => event.currentTarget.select()}
                        placeholder="Preparing your link…"
                        className="field mt-1.5 min-h-12 py-2.5 text-sm font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => void copyResidentLink()}
                        disabled={!residentUrl}
                        className="btn btn-primary btn-sm mt-2.5"
                      >
                        {copied === "copied" ? (
                          <Check aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <Copy aria-hidden="true" className="h-4 w-4" />
                        )}
                        {copied === "copied" ? "Link copied" : "Copy resident link"}
                      </button>
                      <p className="mt-2 text-[13px] font-semibold leading-5 text-muted">
                        Scan the QR code with a phone camera, or copy the link into your neighbour group chat.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3 text-sm font-bold">
                    <Link
                      href={`/s/${encodeURIComponent(code)}/poster`}
                      className="text-link inline-flex min-h-12 items-center gap-1.5"
                    >
                      <Printer aria-hidden="true" className="h-4 w-4" />
                      Open printable QR poster
                    </Link>
                    <Link
                      href={`/s/${encodeURIComponent(code)}/volunteer`}
                      className="text-link inline-flex min-h-12 items-center gap-1.5"
                    >
                      Open the volunteer view
                      <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                    </Link>
                    <span className="w-full break-all text-[13px] font-semibold text-muted sm:w-auto">
                      Volunteer link: {volunteerUrl || "preparing…"}
                    </span>
                  </div>
                </div>
              </details>

              <p role="status" aria-live="polite" className="mt-2 min-h-6 px-1 text-sm font-bold text-ink">
                {copied === "copied"
                  ? "Resident link copied. Paste it into your neighbour group chat."
                  : copied === "error"
                    ? "Could not copy automatically. Open the share panel, select the link and copy it."
                    : ""}
              </p>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

/* ---------- Household card ---------- */

interface CoordinatorHouseholdCardProps {
  household: Household;
  activeAlert: StreetSnapshot["activeAlert"];
  selected: boolean;
  busy: string | null;
  assigning: boolean;
  volunteerName: string;
  onVolunteerNameChange: (value: string) => void;
  onShowOnMap: () => void;
  onTogglePriority: () => void;
  onToggleAssign: () => void;
  onAssign: (event: FormEvent<HTMLFormElement>) => void;
}

function CoordinatorHouseholdCard({
  household,
  activeAlert,
  selected,
  busy,
  assigning,
  volunteerName,
  onVolunteerNameChange,
  onShowOnMap,
  onTogglePriority,
  onToggleAssign,
  onAssign,
}: CoordinatorHouseholdCardProps) {
  const state = getHouseholdState(household, activeAlert);
  const meta = STATUS_META[state];
  const checkIn = household.checkIn;
  const visit = household.visit;
  const answeredBeforeAlert = isSafeCheckInBeforeAlert(household, activeAlert);

  const badgeClass =
    state === "safe"
      ? "bg-safe-soft text-safe"
      : state === "needs_help"
        ? "bg-help-soft text-help"
        : "bg-muted-soft text-muted";

  const accentClass =
    state === "needs_help"
      ? "border-l-help"
      : state === "safe"
        ? "border-l-safe"
        : household.priority
          ? "border-l-amber"
          : "border-l-[#8ea0b1]";

  return (
    <li
      id={`household-${household.id}`}
      className={`scroll-mt-44 rounded-[16px] border border-l-4 bg-paper p-4 sm:p-5 ${accentClass} ${
        selected ? "border-blue ring-2 ring-blue/25" : "border-line"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className={`tag ${badgeClass}`}>
              <span aria-hidden="true">{meta.glyph}</span>
              {meta.label}
            </span>
            {household.priority ? (
              <span className="tag bg-amber-soft text-amber-deep ring-1 ring-amber/60">
                <Star aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
                Priority: check first
              </span>
            ) : null}
          </div>
          <h3 className="mt-2 font-display text-[1.35rem] font-semibold leading-tight text-ink">
            {household.displayName}
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-muted">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
            {household.addressLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={onShowOnMap}
          className="btn btn-ghost btn-sm px-3"
          aria-label={`Show ${household.displayName} on the map`}
        >
          <MapPin aria-hidden="true" className="h-4 w-4" />
          Map
        </button>
      </div>

      {state === "needs_help" && checkIn ? (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {checkIn.needs.map((need) => (
              <span key={need} className="tag bg-help-soft text-help ring-1 ring-help/20">
                {need === "heating"
                  ? "Heating"
                  : need === "food"
                    ? "Food"
                    : need === "medicine"
                      ? "Medicine"
                      : need === "lift"
                        ? "A lift"
                        : "A welfare visit"}
              </span>
            ))}
          </div>
          {checkIn.message ? (
            <blockquote className="mt-2.5 border-l-[3px] border-help/40 pl-3 text-[0.97rem] leading-7 text-ink">
              “{checkIn.message}”
            </blockquote>
          ) : null}
          <p className="mt-2 text-[13px] font-semibold text-muted">Checked in at {formatTime(checkIn.createdAt)}</p>
        </div>
      ) : null}

      {state === "safe" && checkIn ? (
        <p className="mt-3 text-sm font-semibold text-muted">
          Checked in safe at {formatTime(checkIn.createdAt)}.
        </p>
      ) : null}

      {state === "not_checked_in" ? (
        <p
          className={`mt-3 flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-sm font-semibold leading-6 ${
            household.priority ? "bg-amber-soft text-ink" : "bg-muted-soft text-muted"
          }`}
        >
          <span
            aria-hidden="true"
            className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-[13px] font-extrabold text-muted ring-1 ring-line-strong"
          >
            ?
          </span>
          {answeredBeforeAlert
            ? `${household.priority ? "Priority household. " : ""}Checked in safe at ${formatTime(
                checkIn?.createdAt ?? "",
              )}, before this alert started. They need to check in again for this alert.`
            : household.priority
              ? "Priority household and not checked in yet. Please check first."
              : "Not checked in yet."}
        </p>
      ) : null}

      {household.notes ? (
        <p className="mt-2.5 text-sm leading-6 text-muted">
          <span className="font-bold text-ink">Coordinator note:</span> {household.notes}
        </p>
      ) : null}

      {visit ? (
        <div
          className={`mt-3 flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-sm ${
            visit.status === "visited" ? "border-safe/30 bg-safe-soft" : "border-line-strong bg-frost"
          }`}
        >
          {visit.status === "visited" ? (
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-safe" />
          ) : (
            <UserCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-deep" />
          )}
          <div className="min-w-0">
            <p className="font-bold leading-5 text-ink">
              {visit.status === "visited" ? `Visited by ${visit.volunteerName}` : `${visit.volunteerName} is visiting`}
            </p>
            <p className="mt-0.5 text-[13px] font-semibold leading-5 text-muted">
              Updated {formatTime(visit.updatedAt)}
              {visit.note ? ` · “${visit.note}”` : ""}
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <button
          type="button"
          onClick={onTogglePriority}
          disabled={busy !== null}
          aria-pressed={household.priority}
          className={`btn btn-sm ${household.priority ? "border-amber bg-amber-soft text-ink hover:bg-[#fbe6bd]" : "btn-secondary"}`}
        >
          {busy === `priority-${household.id}` ? (
            <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
          ) : (
            <Star aria-hidden="true" className={`h-4 w-4 ${household.priority ? "fill-current text-amber-deep" : ""}`} />
          )}
          {household.priority ? "Priority on" : "Mark priority"}
        </button>
        {visit?.status !== "visited" ? (
          <button
            type="button"
            onClick={onToggleAssign}
            disabled={busy !== null}
            aria-expanded={assigning}
            className="btn btn-secondary btn-sm"
          >
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            {assigning ? "Cancel" : visit ? "Change volunteer" : "Assign volunteer"}
          </button>
        ) : null}
      </div>

      {assigning ? (
        <form
          onSubmit={onAssign}
          className="mt-3 flex flex-col gap-2.5 rounded-[12px] border border-line bg-frost p-3.5 sm:flex-row sm:items-end"
          aria-label={`Assign a volunteer to ${household.displayName}`}
        >
          <div className="min-w-0 flex-1">
            <label htmlFor={`volunteer-${household.id}`} className="block text-[13px] font-bold text-ink">
              Volunteer name
            </label>
            <input
              id={`volunteer-${household.id}`}
              value={volunteerName}
              onChange={(event) => onVolunteerNameChange(event.target.value)}
              placeholder="e.g. Sam"
              autoComplete="name"
              maxLength={60}
              required
              autoFocus
              className="field mt-1.5 min-h-12 py-2.5 text-sm"
            />
            {visit?.status === "assigned" && visit.volunteerName !== volunteerName.trim() && volunteerName.trim() ? (
              <p className="mt-1.5 text-[13px] font-semibold leading-5 text-muted">
                Currently assigned to {visit.volunteerName}. Saving will reassign the visit.
              </p>
            ) : null}
          </div>
          <button type="submit" disabled={busy !== null} className="btn btn-primary btn-sm shrink-0">
            {busy === `assign-${household.id}` ? (
              <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <UserCheck aria-hidden="true" className="h-4 w-4" />
            )}
            {busy === `assign-${household.id}` ? "Assigning…" : visit ? "Reassign visit" : "Assign visit"}
          </button>
        </form>
      ) : null}
    </li>
  );
}
