"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import {
  BellOff,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HandHeart,
  Home,
  LoaderCircle,
  Map as MapIcon,
  MapPin,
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
import { SiteFooter } from "@/components/SiteFooter";
import { StreetStateView } from "@/components/StreetStateView";
import { endAlert, resetDemo, saveVisit, setPriority, startAlert } from "@/lib/adapter";
import { getErrorMessage } from "@/lib/client";
import {
  ALERT_META,
  STATUS_META,
  countStatuses,
  formatAlertTitle,
  getHouseholdState,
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

export default function CoordinatorPage() {
  const params = useParams<{ joinCode: string }>();
  const joinCode = decodeURIComponent(String(params.joinCode ?? ""));
  const { mode, snapshot, status, error, refreshError, refresh, refreshing } = useStreetData(joinCode);

  return (
    <>
      <AppHeader streetCode={snapshot?.street.joinCode ?? joinCode} activeRole="coordinator" />
      <DemoBanner mode={mode} isDemoStreet={Boolean(snapshot?.street.isDemo)} />
      {status === "loading" || mode === null ? <StreetStateView kind="loading" /> : null}
      {status === "not_found" ? <StreetStateView kind="not_found" joinCode={joinCode} /> : null}
      {status === "error" ? (
        <StreetStateView kind="error" message={error} onRetry={() => void refresh()} />
      ) : null}
      {snapshot && mode && status === "ready" ? (
        <CoordinatorView
          key={snapshot.street.id}
          mode={mode}
          snapshot={snapshot}
          refresh={refresh}
          refreshError={refreshError}
          refreshing={refreshing}
        />
      ) : null}
      <SiteFooter minimal />
    </>
  );
}

interface CoordinatorViewProps {
  mode: DataMode;
  snapshot: StreetSnapshot;
  refresh: () => Promise<void>;
  refreshError: string | null;
  refreshing: boolean;
}

function CoordinatorView({ mode, snapshot, refresh, refreshError, refreshing }: CoordinatorViewProps) {
  const code = snapshot.street.joinCode;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string } | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("welcome") === "1"
      ? { text: "Your street is ready. Share the resident link below, then start an alert when you need to." }
      : null;
  });
  const [actionError, setActionError] = useState<string | null>(null);
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [volunteerName, setVolunteerName] = useState("");
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
    const base = configured || window.location.origin;
    setOrigin(base.replace(/\/+$/, ""));
  }, []);

  useEffect(() => {
    if (copied !== "copied") return;
    const timer = window.setTimeout(() => setCopied("idle"), 2600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const sortedHouseholds = useMemo(() => sortHouseholdsForCoordinator(snapshot.households), [snapshot.households]);
  const counts = useMemo(() => countStatuses(snapshot.households), [snapshot.households]);
  const activeAlert = snapshot.activeAlert;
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
      setActionError(getErrorMessage(caught, "That change couldn't be saved. Please try again."));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function handleStartAlert(kind: AlertKind) {
    await run(
      `alert-${kind}`,
      () => startAlert(mode, code, kind),
      `${ALERT_META[kind].label} alert started. Neighbours will see it at the top of their check-in page.`,
    );
  }

  async function handleEndAlert() {
    await run(
      "alert-end",
      () => endAlert(mode, code),
      "Alert ended. The resident page now shows that no alert is active.",
    );
  }

  async function handleTogglePriority(household: Household) {
    const next = !household.priority;
    await run(
      `priority-${household.id}`,
      () => setPriority(mode, code, household.id, next),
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
      () => saveVisit(mode, code, { householdId: household.id, volunteerName: name, status: "assigned", note: "" }),
      `${name} is assigned to visit ${household.displayName}. The volunteer view has been updated.`,
    );
    if (saved) {
      setAssigningId(null);
      setVolunteerName("");
    }
  }

  async function handleReset() {
    const confirmed = window.confirm(
      "Reset the demo street to its original sample households, check-ins, visits and no active alert?",
    );
    if (!confirmed) return;
    const saved = await run(
      "reset",
      () => resetDemo(mode, code),
      "Demo street reset to its original 12 sample households and statuses.",
    );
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
    } catch {
      setCopied("error");
    }
  }

  const counterCards: { state: HouseholdState; count: number; hint: string }[] = [
    { state: "safe", count: counts.safe, hint: "Checked in and okay" },
    { state: "needs_help", count: counts.needsHelp, hint: "Asked for support" },
    { state: "not_checked_in", count: counts.notCheckedIn, hint: "Still to check" },
  ];

  return (
    <main id="main" className="flex-1 py-7 lg:py-10">
      <div className="wrap">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="eyebrow">Coordinator dashboard</p>
              {snapshot.street.isDemo ? (
                <span className="tag bg-amber-soft text-amber-deep ring-1 ring-amber/50">Demo street</span>
              ) : null}
            </div>
            <h1 className="mt-1.5 font-display text-[2.2rem] font-semibold leading-[1.05] sm:text-[2.8rem]">
              {snapshot.street.name}
            </h1>
            <p className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-muted">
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
            <span className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-xs font-bold text-muted">
              <span className="live-dot" aria-hidden="true" />
              Live updates on
            </span>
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
            {snapshot.street.isDemo ? (
              <button
                type="button"
                onClick={() => void handleReset()}
                disabled={busy !== null}
                className="btn btn-secondary btn-sm text-amber-deep"
              >
                {busy === "reset" ? (
                  <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw aria-hidden="true" className="h-4 w-4" />
                )}
                {busy === "reset" ? "Resetting…" : "Reset demo"}
              </button>
            ) : null}
          </div>
        </div>

        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex items-start justify-between gap-4 rounded-2xl border border-safe/25 bg-safe-soft px-4 py-3.5 text-sm font-bold text-ink"
          >
            <span className="flex items-start gap-2.5">
              <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-safe" />
              {notice.text}
            </span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="shrink-0 rounded-full px-2 py-1 text-xs font-extrabold text-muted hover:bg-white hover:text-ink"
              aria-label="Dismiss message"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="mt-4 flex items-start justify-between gap-4 rounded-2xl border border-help/25 bg-help-soft px-4 py-3.5 text-sm font-bold text-help"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="shrink-0 rounded-full px-2 py-1 text-xs font-extrabold hover:bg-white"
              aria-label="Dismiss error"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {refreshError ? (
          <div
            role="alert"
            className="mt-4 flex flex-col gap-3 rounded-2xl border border-help/25 bg-help-soft px-4 py-3.5 text-sm font-bold text-help sm:flex-row sm:items-center sm:justify-between"
          >
            <span>Live update problem: {refreshError} The figures below may be a little out of date.</span>
            <button type="button" onClick={() => void refresh()} className="btn btn-secondary btn-sm self-start sm:self-auto">
              Refresh now
            </button>
          </div>
        ) : null}

        <section className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Household status counts">
          {counterCards.map(({ state, count, hint }) => {
            const meta = STATUS_META[state];
            const Icon = STATUS_ICONS[state];
            return (
              <div key={state} className="panel flex items-center gap-4 p-4 sm:p-5">
                <span
                  aria-hidden="true"
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white"
                  style={{ backgroundColor: meta.color }}
                >
                  <Icon className="h-6 w-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-ink">{meta.label}</p>
                  <p className="mt-0.5 truncate text-xs font-semibold text-muted">{hint}</p>
                </div>
                <p className={`font-display text-[2.4rem] font-semibold leading-none ${meta.textClass}`}>{count}</p>
              </div>
            );
          })}
        </section>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.04fr_0.96fr] xl:items-start">
          <div className="space-y-6">
            <section className="panel p-5 sm:p-6" aria-labelledby="alert-heading">
              <div className="flex items-start gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-soft text-amber-deep" aria-hidden="true">
                  <BellRing className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="alert-heading" className="font-display text-2xl font-semibold">
                    Street alert
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted">
                    Post what is happening so residents see it at the top of their check-in page.
                  </p>
                </div>
              </div>

              {activeAlert ? (
                <div className="mt-4 rounded-2xl border-2 border-amber bg-amber-soft p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-extrabold leading-6 text-ink">
                        {formatAlertTitle(activeAlert.kind, snapshot.street.name)}
                      </p>
                      <p className="mt-1 text-sm font-semibold text-ink/70">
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
                <p className="mt-4 rounded-2xl border border-dashed border-line bg-frost px-4 py-3 text-sm font-semibold text-muted">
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
                      className={`flex min-h-[64px] items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-3 text-[0.95rem] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                        isActive
                          ? "border-amber bg-amber-soft text-ink"
                          : "border-line bg-white text-ink hover:border-blue hover:bg-frost"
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
              <p className="mt-3 text-xs font-semibold leading-5 text-muted">
                Starting a new alert replaces the current one. Ending an alert keeps it in the alert history.
              </p>
            </section>

            <section className="panel overflow-hidden" aria-labelledby="map-heading">
              <div className="flex flex-wrap items-start justify-between gap-3 px-5 pb-4 pt-5 sm:px-6">
                <div className="flex items-start gap-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-mist text-blue" aria-hidden="true">
                    <MapIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 id="map-heading" className="font-display text-2xl font-semibold">
                      Street map
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted">
                      Every home is pinned by status. Pick a pin or a home in the list to highlight it.
                    </p>
                  </div>
                </div>
                <span className="tag bg-mist text-blue">{snapshot.households.length} homes</span>
              </div>

              <div className="relative isolate z-0 border-y border-line">
                <HouseholdMap
                  households={snapshot.households}
                  selectedId={selectedId}
                  onSelect={selectFromMap}
                  className="h-[380px] w-full sm:h-[450px]"
                />
              </div>

              <div className="bg-frost/60 px-5 py-4 sm:px-6">
                <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold text-ink" aria-label="Map legend">
                  {HOUSEHOLD_STATES.map((state) => {
                    const meta = STATUS_META[state];
                    return (
                      <li key={state} className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="grid h-6 w-6 place-items-center rounded-full text-xs text-white ring-2 ring-white"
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
                      className="grid h-6 w-6 place-items-center rounded-full bg-amber text-xs text-ink ring-2 ring-white"
                    >
                      ★
                    </span>
                    Priority household
                  </li>
                </ul>
                <p className="mt-2.5 text-xs font-semibold leading-5 text-muted">
                  Map tiles come from OpenStreetMap. If tiles cannot load, the pins, statuses and household list still
                  work.
                </p>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="panel p-5 sm:p-6" aria-labelledby="share-heading">
              <div className="flex items-start gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-mist text-blue" aria-hidden="true">
                  <QrCode className="h-5 w-5" />
                </span>
                <div>
                  <h2 id="share-heading" className="font-display text-2xl font-semibold">
                    Share the resident check-in
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted">
                    Neighbours scan the code or open the link. No app and no login.
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="mx-auto shrink-0 rounded-2xl border border-line bg-white p-3 shadow-sm sm:mx-0">
                  {residentUrl ? (
                    <QRCodeSVG
                      value={residentUrl}
                      size={152}
                      level="M"
                      marginSize={2}
                      bgColor="#ffffff"
                      fgColor="#0d2742"
                      title={`QR code for the ${snapshot.street.name} resident check-in page`}
                    />
                  ) : (
                    <div className="skeleton h-[152px] w-[152px]" aria-label="Preparing QR code" role="status" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <label htmlFor="resident-link" className="block text-sm font-extrabold text-ink">
                    Resident link
                  </label>
                  <input
                    id="resident-link"
                    readOnly
                    value={residentUrl}
                    onFocus={(event) => event.currentTarget.select()}
                    placeholder="Preparing your link…"
                    className="field mt-1.5 min-h-11 py-2.5 text-sm font-semibold"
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
                  <p role="status" aria-live="polite" className="mt-2 text-xs font-semibold leading-5 text-muted">
                    {copied === "copied"
                      ? "Copied. Paste it into your neighbour group chat."
                      : copied === "error"
                        ? "Could not copy automatically. Select the link above and copy it."
                        : "Scan the QR code with a phone camera, or copy and share the link."}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-3 text-sm font-bold">
                <Link href={`/s/${encodeURIComponent(code)}/volunteer`} className="text-link inline-flex min-h-10 items-center gap-1.5">
                  Open the volunteer view
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                </Link>
                <span className="text-xs font-semibold text-muted">Volunteer link: {volunteerUrl || "preparing…"}</span>
              </div>
            </section>

            <section aria-labelledby="households-heading">
              <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2 px-1">
                <div>
                  <h2 id="households-heading" className="font-display text-2xl font-semibold">
                    Households
                  </h2>
                  <p className="mt-1 text-sm font-semibold leading-6 text-muted">
                    Needs help first, then priority homes not checked in, then everyone else not checked in.
                  </p>
                </div>
                <span className="tag bg-white text-muted ring-1 ring-line">{sortedHouseholds.length} homes</span>
              </div>

              {sortedHouseholds.length === 0 ? (
                <div className="panel p-7 text-center">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-mist text-blue" aria-hidden="true">
                    <Home className="h-7 w-7" />
                  </span>
                  <h3 className="mt-4 font-display text-2xl font-semibold">No households yet</h3>
                  <p className="mx-auto mt-2 max-w-md leading-7 text-muted">
                    Share the resident link or QR code above. When someone adds their home, it will appear here and on
                    the map straight away.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {sortedHouseholds.map((household) => (
                    <CoordinatorHouseholdCard
                      key={household.id}
                      household={household}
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
          </div>
        </div>
      </div>
    </main>
  );
}

interface CoordinatorHouseholdCardProps {
  household: Household;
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
  const state = getHouseholdState(household);
  const meta = STATUS_META[state];
  const checkIn = household.checkIn;
  const visit = household.visit;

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
          : "border-l-[#9fb0c1]";

  return (
    <li
      id={`household-${household.id}`}
      className={`scroll-mt-36 overflow-hidden rounded-3xl border border-l-[6px] bg-white p-4 shadow-[0_8px_26px_rgba(16,42,67,0.05)] transition sm:p-5 ${accentClass} ${
        selected ? "border-blue ring-2 ring-blue/15" : "border-line"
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
          <h3 className="mt-2.5 font-display text-[1.4rem] font-semibold leading-tight text-ink">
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
              <span key={need} className="tag bg-help-soft text-help ring-1 ring-help/15">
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
            <blockquote className="mt-2.5 border-l-[3px] border-help/35 pl-3 text-[0.95rem] leading-6 text-ink/90">
              “{checkIn.message}”
            </blockquote>
          ) : null}
          <p className="mt-2 text-xs font-semibold text-muted">Checked in at {formatTime(checkIn.createdAt)}</p>
        </div>
      ) : null}

      {state === "safe" && checkIn ? (
        <p className="mt-3 text-sm font-semibold text-muted">
          Checked in safe at {formatTime(checkIn.createdAt)}.
        </p>
      ) : null}

      {state === "not_checked_in" ? (
        <p
          className={`mt-3 flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold leading-6 ${
            household.priority ? "bg-amber-soft text-ink" : "bg-muted-soft text-muted"
          }`}
        >
          <span
            aria-hidden="true"
            className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white text-xs font-extrabold text-muted ring-1 ring-line"
          >
            ?
          </span>
          {household.priority
            ? "Priority household and not checked in yet. Please check first."
            : "Not checked in yet."}
        </p>
      ) : null}

      {household.notes ? (
        <p className="mt-2.5 text-sm leading-6 text-muted">
          <span className="font-extrabold text-ink">Coordinator note:</span> {household.notes}
        </p>
      ) : null}

      {visit ? (
        <div
          className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${
            visit.status === "visited" ? "border-safe/25 bg-safe-soft" : "border-blue/20 bg-[#edf4fb]"
          }`}
        >
          {visit.status === "visited" ? (
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-safe" />
          ) : (
            <UserCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue" />
          )}
          <div className="min-w-0">
            <p className="font-extrabold leading-5 text-ink">
              {visit.status === "visited" ? `Visited by ${visit.volunteerName}` : `${visit.volunteerName} is visiting`}
            </p>
            <p className="mt-0.5 text-xs font-semibold leading-5 text-muted">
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
          className={`btn btn-sm ${
            household.priority
              ? "border border-amber bg-amber-soft text-ink hover:bg-[#ffe8b5]"
              : "btn-secondary"
          }`}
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
          className="rise-in mt-3 flex flex-col gap-2.5 rounded-2xl border border-line bg-frost p-3.5 sm:flex-row sm:items-end"
          aria-label={`Assign a volunteer to ${household.displayName}`}
        >
          <div className="min-w-0 flex-1">
            <label htmlFor={`volunteer-${household.id}`} className="block text-xs font-extrabold text-ink">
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
              className="field mt-1.5 min-h-11 py-2.5 text-sm"
            />
          </div>
          <button type="submit" disabled={busy !== null} className="btn btn-primary btn-sm shrink-0">
            {busy === `assign-${household.id}` ? (
              <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
            ) : (
              <UserCheck aria-hidden="true" className="h-4 w-4" />
            )}
            {busy === `assign-${household.id}` ? "Assigning…" : "Assign visit"}
          </button>
        </form>
      ) : null}
    </li>
  );
}
