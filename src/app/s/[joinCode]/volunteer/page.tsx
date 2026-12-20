"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  HandHeart,
  Home,
  LoaderCircle,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Star,
  UserCheck,
  UsersRound,
} from "lucide-react";
import { AlertBanner } from "@/components/AlertBanner";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/DemoBanner";
import { LiveUpdated } from "@/components/LiveUpdated";
import { SiteFooter } from "@/components/SiteFooter";
import { StreetStateView } from "@/components/StreetStateView";
import { saveVisit } from "@/lib/adapter";
import { ApiRequestError, getErrorMessage } from "@/lib/client";
import {
  NEED_LABELS,
  STATUS_META,
  getHouseholdState,
  isSafeCheckInBeforeAlert,
  sortHouseholdsForVolunteer,
} from "@/lib/status";
import type { DataMode, Household, StreetSnapshot } from "@/lib/types";
import { useStreetData } from "@/lib/useStreetData";

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "just now";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export default function VolunteerPage() {
  const params = useParams<{ joinCode: string }>();
  const joinCode = decodeURIComponent(String(params.joinCode ?? ""));
  const { mode, snapshot, status, error, refreshError, refresh, refreshing, lastUpdatedAt } =
    useStreetData(joinCode);

  return (
    <>
      <AppHeader streetCode={snapshot?.street.joinCode ?? joinCode} activeRole="volunteer" />
      <DemoBanner mode={mode} isDemoStreet={Boolean(snapshot?.street.isDemo)} />
      {status === "loading" || mode === null ? <StreetStateView kind="loading" /> : null}
      {status === "not_found" ? <StreetStateView kind="not_found" joinCode={joinCode} /> : null}
      {status === "error" ? (
        <StreetStateView kind="error" message={error} onRetry={() => void refresh()} />
      ) : null}
      {snapshot && mode && status === "ready" ? (
        <VolunteerView
          key={snapshot.street.id}
          mode={mode}
          snapshot={snapshot}
          refresh={refresh}
          refreshError={refreshError}
          refreshing={refreshing}
          lastUpdatedAt={lastUpdatedAt}
        />
      ) : null}
      <SiteFooter minimal />
    </>
  );
}

interface VolunteerViewProps {
  mode: DataMode;
  snapshot: StreetSnapshot;
  refresh: () => Promise<void>;
  refreshError: string | null;
  refreshing: boolean;
  lastUpdatedAt: number | null;
}

function VolunteerView({ mode, snapshot, refresh, refreshError, refreshing, lastUpdatedAt }: VolunteerViewProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const activeAlert = snapshot.activeAlert;
  const sorted = useMemo(
    () => sortHouseholdsForVolunteer(snapshot.households, activeAlert),
    [snapshot.households, activeAlert],
  );

  const helpWaiting = snapshot.households.filter(
    (household) =>
      getHouseholdState(household, activeAlert) === "needs_help" && household.visit?.status !== "visited",
  ).length;
  const visitsAssigned = sorted.filter((household) => household.visit?.status === "assigned").length;
  const notCheckedIn = snapshot.households.filter(
    (household) => getHouseholdState(household, activeAlert) === "not_checked_in",
  ).length;
  const hasHomes = snapshot.households.length > 0;
  const allSafe = hasHomes && notCheckedIn === 0 && helpWaiting === 0 && visitsAssigned === 0;

  async function handleChanged(message: string | null) {
    setNotice(message);
    await refresh();
  }

  return (
    <main id="main" className="flex-1 py-6 lg:py-9">
      <div className="wrap">
        <div className="mx-auto max-w-4xl">
          <AlertBanner alert={activeAlert} streetName={snapshot.street.name} showWhenInactive />

          <div className="mt-6">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="eyebrow">Volunteer view</p>
              {snapshot.street.isDemo ? (
                <span className="tag bg-amber-soft text-amber-deep ring-1 ring-amber/60">Demo street</span>
              ) : null}
            </div>
            <h1 className="mt-1.5 font-display text-[2.1rem] font-semibold leading-[1.05] sm:text-[2.6rem]">
              Who can you check on?
            </h1>
            <p className="mt-3 max-w-2xl text-[1.06rem] leading-8 text-muted">
              {snapshot.street.name} · {snapshot.street.area}. Take a visit you can do and the coordinator will see your
              name straight away. Priority households come first. You don&apos;t need a PIN to help.
            </p>
          </div>

          <LiveUpdated lastUpdatedAt={lastUpdatedAt} refreshing={refreshing} onRefresh={refresh} />

          {notice ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 flex items-start justify-between gap-4 rounded-[14px] border border-safe/30 bg-safe-soft px-4 py-3.5 text-sm font-bold text-ink"
            >
              <span className="flex items-start gap-2.5">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-safe" />
                {notice}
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

          {refreshError ? (
            <div
              role="alert"
              className="mt-4 flex flex-col gap-3 rounded-[14px] border border-help/30 bg-help-soft px-4 py-3.5 text-sm font-bold text-help sm:flex-row sm:items-center sm:justify-between"
            >
              <span>Live update problem: {refreshError} The list below may be a little out of date.</span>
              <button type="button" onClick={() => void refresh()} className="btn btn-secondary btn-sm self-start sm:self-auto">
                Refresh now
              </button>
            </div>
          ) : null}

          <div className="mt-5 grid grid-cols-3 gap-2.5 sm:gap-4" aria-label="Volunteer queue summary">
            <div data-snow className="panel px-3 py-3.5 sm:px-4">
              <p className="text-[13px] font-bold leading-5 text-muted sm:text-sm">Help requests waiting</p>
              <p className="mt-1 font-display text-3xl font-semibold leading-none tabular-nums text-help">{helpWaiting}</p>
            </div>
            <div data-snow className="panel px-3 py-3.5 sm:px-4">
              <p className="text-[13px] font-bold leading-5 text-muted sm:text-sm">Volunteers on the way</p>
              <p className="mt-1 font-display text-3xl font-semibold leading-none tabular-nums text-amber-deep">{visitsAssigned}</p>
            </div>
            <div data-snow className="panel px-3 py-3.5 sm:px-4">
              <p className="text-[13px] font-bold leading-5 text-muted sm:text-sm">Not checked in</p>
              <p className="mt-1 font-display text-3xl font-semibold leading-none tabular-nums text-ink">{notCheckedIn}</p>
            </div>
          </div>

          <section className="mt-6" aria-labelledby="visit-list-heading">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="visit-list-heading" className="font-display text-2xl font-semibold">
                  Visit list
                </h2>
                <p className="mt-1 text-sm font-semibold leading-6 text-muted">
                  Priority first. Take one visit at a time and only mark it visited once you have checked.
                </p>
              </div>
              {hasHomes ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-0.5 text-[13px] font-bold text-ink ring-1 ring-line">
                  {sorted.length} {sorted.length === 1 ? "visit" : "visits"} to see
                </span>
              ) : null}
            </div>

            {hasHomes && sorted.length === 0 ? (
              <div className="panel p-7 text-center sm:p-9">
                <span aria-hidden="true" className="mx-auto grid h-16 w-16 place-items-center rounded-[14px] bg-safe-soft text-safe">
                  <ShieldCheck className="h-8 w-8" />
                </span>
                <h3 className="mt-4 font-display text-2xl font-semibold">
                  {allSafe ? "Everyone is accounted for" : "Nothing needs a visit right now"}
                </h3>
                <p className="mx-auto mt-2 max-w-lg text-[1.02rem] leading-8 text-muted">
                  Every household on this street is marked safe{activeAlert ? " since this alert started" : ""}. If
                  someone&apos;s situation changes, their check-in will appear here live. You can close this page and
                  check back later.
                </p>
              </div>
            ) : null}

            {hasHomes && sorted.length > 0 ? (
              <ul className="space-y-3.5">
                {sorted.map((household, index) => (
                  <VolunteerCard
                    key={household.id}
                    routeNumber={index + 1}
                    mode={mode}
                    code={snapshot.street.joinCode}
                    household={household}
                    activeAlert={activeAlert}
                    onChanged={handleChanged}
                  />
                ))}
              </ul>
            ) : null}

            {!hasHomes ? (
              <div className="panel p-7 text-center sm:p-9">
                <span aria-hidden="true" className="mx-auto grid h-16 w-16 place-items-center rounded-[14px] bg-mist text-blue">
                  <Home className="h-8 w-8" />
                </span>
                <h3 className="mt-4 font-display text-2xl font-semibold">No homes on this street yet</h3>
                <p className="mx-auto mt-2 max-w-lg text-[1.02rem] leading-8 text-muted">
                  Ask the coordinator to share the resident check-in link with neighbours. Homes will appear here as
                  soon as they are added.
                </p>
              </div>
            ) : null}
          </section>

          <div className="mt-6 flex items-start gap-3.5 rounded-[18px] border-2 border-amber bg-amber-soft p-5 sm:p-6">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] bg-ink text-amber" aria-hidden="true">
              <UsersRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold">A safe visit</h2>
              <p className="mt-1.5 text-[1.02rem] leading-8 text-ink">
                Only visit if it is safe for you to travel. Knock, introduce yourself and keep a respectful distance.
                Never enter a stranger&apos;s home if you feel unsafe. If someone is in immediate danger, call{" "}
                <strong className="font-bold">999</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

interface VolunteerCardProps {
  routeNumber: number;
  mode: DataMode;
  code: string;
  household: Household;
  activeAlert: StreetSnapshot["activeAlert"];
  onChanged: (message: string | null) => Promise<void>;
}

function VolunteerCard({ routeNumber, mode, code, household, activeAlert, onChanged }: VolunteerCardProps) {
  const state = getHouseholdState(household, activeAlert);
  const meta = STATUS_META[state];
  const checkIn = household.checkIn;
  const visit = household.visit;
  const assigned = visit?.status === "assigned";
  const visited = visit?.status === "visited";
  const answeredBeforeAlert = isSafeCheckInBeforeAlert(household, activeAlert);

  const [name, setName] = useState(assigned && visit ? visit.volunteerName : "");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<"assigned" | "visited" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A visit that belongs to someone else: the name comes from the server's 409 response.
  const [conflict, setConflict] = useState<{ code?: string; heldBy?: string; message: string } | null>(null);

  const accentClass =
    state === "needs_help"
      ? "border-l-help"
      : state === "safe"
        ? "border-l-safe"
        : household.priority
          ? "border-l-amber"
          : "border-l-[#8ea0b1]";

  const badgeClass =
    state === "safe"
      ? "bg-safe-soft text-safe"
      : state === "needs_help"
        ? "bg-help-soft text-help"
        : "bg-muted-soft text-muted";

  /**
   * Save a visit. A 409 conflict means another volunteer already has it (or it
   * is already done), so we show who has it and refresh the list behind it.
   */
  async function save(
    status: "assigned" | "visited",
    input: { volunteerName: string; note: string },
    successMessage: string,
    fallbackError: string,
  ): Promise<boolean> {
    setPending(status);
    setError(null);
    setConflict(null);
    try {
      await saveVisit(mode, code, {
        householdId: household.id,
        volunteerName: input.volunteerName,
        status,
        note: input.note,
      });
      setNote("");
      await onChanged(successMessage);
      return true;
    } catch (caught) {
      if (caught instanceof ApiRequestError && caught.status === 409) {
        setConflict({ code: caught.code, heldBy: caught.heldBy, message: caught.message });
        // Pick up the latest holder so the card shows who has the visit now.
        await onChanged(null);
        return false;
      }
      setError(getErrorMessage(caught, fallbackError));
      return false;
    } finally {
      setPending(null);
    }
  }

  async function takeVisit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const volunteerName = name.trim();
    if (!volunteerName) {
      setError("Enter your name so the coordinator knows who is visiting.");
      return;
    }
    const saved = await save(
      "assigned",
      { volunteerName, note: "" },
      `You’re down to visit ${household.displayName}. The coordinator can see your name.`,
      "We couldn't save your visit. Please try again.",
    );
    if (saved) setConflict(null);
  }

  async function markVisited(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !visit) return;
    await save(
      "visited",
      { volunteerName: visit.volunteerName, note },
      `${household.displayName} is marked as visited. Thank you for checking in.`,
      "We couldn't mark this visit as done. Please try again.",
    );
  }

  return (
    <li
      id={`visit-${household.id}`}
      className={`scroll-mt-44 rounded-[16px] border border-l-4 bg-paper p-4 sm:p-5 ${accentClass}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="tag bg-navy text-white" aria-label={`Visit ${routeNumber} in route order`}>
              {routeNumber}
            </span>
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
            {assigned ? (
              <span className="tag bg-mist text-ink ring-1 ring-line-strong">
                <UserCheck aria-hidden="true" className="h-3.5 w-3.5 text-amber-deep" />
                Volunteer on the way
              </span>
            ) : null}
            {visited ? (
              <span className="tag bg-safe-soft text-safe ring-1 ring-safe/25">
                <Check aria-hidden="true" className="h-3.5 w-3.5" />
                Visit done
              </span>
            ) : null}
          </div>
          <h3 className="mt-2 font-display text-[1.45rem] font-semibold leading-tight text-ink">
            {household.displayName}
          </h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-muted">
            <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
            {household.addressLabel}
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-2.5">
        {state === "needs_help" && checkIn ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {checkIn.needs.map((need) => (
                <span key={need} className="tag bg-help-soft text-help ring-1 ring-help/20">
                  {NEED_LABELS[need]}
                </span>
              ))}
            </div>
            {checkIn.message ? (
              <blockquote className="border-l-[3px] border-help/40 pl-3 text-[0.97rem] leading-7 text-ink">
                “{checkIn.message}”
              </blockquote>
            ) : null}
            <p className="text-[13px] font-semibold text-muted">Checked in at {formatTime(checkIn.createdAt)}</p>
          </>
        ) : null}

        {state === "not_checked_in" ? (
          <p
            className={`flex items-start gap-2 rounded-[10px] px-3 py-2.5 text-sm font-semibold leading-6 ${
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
                )}, before this alert started, so they need a knock to check in again.`
              : household.priority
                ? "Priority household and not checked in yet. A knock from a volunteer would help."
                : "Not checked in yet. They may be fine, or they may need a hand."}
          </p>
        ) : null}

        {state === "safe" && checkIn ? (
          <p className="rounded-[10px] bg-safe-soft px-3 py-2.5 text-sm font-semibold leading-6 text-ink">
            Checked in safe at {formatTime(checkIn.createdAt)}. A coordinator has asked for this visit anyway.
          </p>
        ) : null}

        {household.notes ? (
          <p className="text-sm leading-6 text-muted">
            <span className="font-bold text-ink">Coordinator note:</span> {household.notes}
          </p>
        ) : null}
      </div>

      {visit ? (
        <div
          className={`mt-3 flex items-start gap-2.5 rounded-[10px] border px-3 py-2.5 text-sm ${
            visited ? "border-safe/30 bg-safe-soft" : "border-line-strong bg-frost"
          }`}
        >
          {visited ? (
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-safe" />
          ) : (
            <UserCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-deep" />
          )}
          <div className="min-w-0">
            <p className="font-bold leading-5 text-ink">
              {visited ? `Visited by ${visit.volunteerName}` : `${visit.volunteerName} is visiting`}
            </p>
            <p className="mt-0.5 text-[13px] font-semibold leading-5 text-muted">
              Updated {formatTime(visit.updatedAt)}
              {visit.note ? ` · “${visit.note}”` : ""}
            </p>
          </div>
        </div>
      ) : null}

      {conflict ? (
        <div
          role="alert"
          className="mt-3 flex flex-col gap-3 rounded-[12px] border-2 border-amber bg-amber-soft px-3.5 py-3 text-sm text-ink sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="leading-6">
            <strong className="font-bold">
              {conflict.code === "already_visited"
                ? "This visit is already done."
                : conflict.heldBy
                  ? `${conflict.heldBy} already has this visit.`
                  : "This visit belongs to another volunteer."}
            </strong>{" "}
            {conflict.message}
          </span>
          <button
            type="button"
            onClick={() => {
              setConflict(null);
              void onChanged(null);
            }}
            className="btn btn-secondary btn-sm shrink-0 self-start sm:self-auto"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Got it
          </button>
        </div>
      ) : null}

      {!visited ? (
        <div className="mt-4 border-t border-line pt-4">
          {assigned && visit ? (
            <form onSubmit={markVisited} className="space-y-3" aria-label={`Mark the visit to ${household.displayName} as visited`}>
              <div>
                <label htmlFor={`visit-note-${household.id}`} className="block text-sm font-bold text-ink">
                  How did the visit go? <span className="font-semibold text-muted">(optional)</span>
                </label>
                <textarea
                  id={`visit-note-${household.id}`}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="For example: dropped off bread and milk, had a quick chat."
                  className="field mt-1.5 resize-y py-2.5"
                  aria-describedby={`visit-note-help-${household.id}`}
                />
                <p id={`visit-note-help-${household.id}`} className="mt-1.5 text-[13px] font-semibold leading-5 text-muted">
                  The coordinator can read this note. Please don&apos;t include phone numbers or medical details.
                </p>
              </div>
              <button type="submit" disabled={pending !== null} className="btn btn-primary w-full sm:w-auto">
                {pending === "visited" ? (
                  <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                )}
                {pending === "visited" ? "Saving…" : "Mark visited"}
              </button>
            </form>
          ) : (
            <form
              onSubmit={takeVisit}
              className="flex flex-col gap-2.5 sm:flex-row sm:items-end"
              aria-label={`Take the visit to ${household.displayName}`}
            >
              <div className="min-w-0 flex-1">
                <label htmlFor={`volunteer-name-${household.id}`} className="block text-sm font-bold text-ink">
                  Your name
                </label>
                <input
                  id={`volunteer-name-${household.id}`}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Alex"
                  autoComplete="name"
                  maxLength={60}
                  required
                  className="field mt-1.5 min-h-12 py-2.5"
                />
              </div>
              <button type="submit" disabled={pending !== null} className="btn btn-primary shrink-0">
                {pending === "assigned" ? (
                  <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                ) : (
                  <HandHeart aria-hidden="true" className="h-4 w-4" />
                )}
                {pending === "assigned" ? "Taking visit…" : "I’ll visit"}
              </button>
            </form>
          )}
          {assigned && visit ? (
            <p className="mt-2.5 text-[13px] font-semibold leading-5 text-muted">
              {visit.volunteerName} is already on this visit. If you are {visit.volunteerName}, add a note and mark it
              visited. If you are someone else, ask the coordinator to reassign it.
            </p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 rounded-[10px] bg-help-soft px-3.5 py-2.5 text-sm font-bold text-help">
          {error}
        </p>
      ) : null}
    </li>
  );
}
