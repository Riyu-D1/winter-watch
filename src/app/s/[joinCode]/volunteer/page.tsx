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
  ShieldCheck,
  Star,
  UserCheck,
  UsersRound,
} from "lucide-react";
import { AlertBanner } from "@/components/AlertBanner";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/DemoBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { StreetStateView } from "@/components/StreetStateView";
import { saveVisit } from "@/lib/adapter";
import { getErrorMessage } from "@/lib/client";
import {
  NEED_LABELS,
  STATUS_META,
  getHouseholdState,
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
  const { mode, snapshot, status, error, refreshError, refresh } = useStreetData(joinCode);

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
}

function VolunteerView({ mode, snapshot, refresh, refreshError }: VolunteerViewProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const sorted = useMemo(() => sortHouseholdsForVolunteer(snapshot.households), [snapshot.households]);

  const helpWaiting = sorted.filter(
    (household) => getHouseholdState(household) === "needs_help" && household.visit?.status !== "visited",
  ).length;
  const visitsAssigned = sorted.filter((household) => household.visit?.status === "assigned").length;
  const notCheckedIn = sorted.filter((household) => getHouseholdState(household) === "not_checked_in").length;
  const hasHomes = snapshot.households.length > 0;

  async function handleChanged(message: string) {
    setNotice(message);
    await refresh();
  }

  return (
    <main id="main" className="flex-1 py-7 lg:py-10">
      <div className="wrap">
        <div className="mx-auto max-w-4xl">
          <AlertBanner alert={snapshot.activeAlert} streetName={snapshot.street.name} showWhenInactive />

          <div className="mt-7">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="eyebrow">Volunteer view</p>
              {snapshot.street.isDemo ? (
                <span className="tag bg-amber-soft text-amber-deep ring-1 ring-amber/50">Demo street</span>
              ) : null}
            </div>
            <h1 className="mt-1.5 font-display text-[2.2rem] font-semibold leading-[1.05] sm:text-[2.8rem]">
              Who can you check on?
            </h1>
            <p className="mt-3 max-w-2xl text-[1.04rem] leading-8 text-muted">
              {snapshot.street.name} · {snapshot.street.area}. Take a visit you can do and the coordinator will see your
              name straight away. Priority households come first.
            </p>
          </div>

          {notice ? (
            <div
              role="status"
              aria-live="polite"
              className="mt-5 flex items-start justify-between gap-4 rounded-2xl border border-safe/25 bg-safe-soft px-4 py-3.5 text-sm font-bold text-ink"
            >
              <span className="flex items-start gap-2.5">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-safe" />
                {notice}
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

          {refreshError ? (
            <div
              role="alert"
              className="mt-5 flex flex-col gap-3 rounded-2xl border border-help/25 bg-help-soft px-4 py-3.5 text-sm font-bold text-help sm:flex-row sm:items-center sm:justify-between"
            >
              <span>Live update problem: {refreshError} The list below may be a little out of date.</span>
              <button type="button" onClick={() => void refresh()} className="btn btn-secondary btn-sm self-start sm:self-auto">
                Refresh now
              </button>
            </div>
          ) : null}

          <div className="mt-6 grid grid-cols-3 gap-2.5 sm:gap-3" aria-label="Volunteer queue summary">
            <div className="rounded-2xl border border-line bg-white px-3 py-3.5 sm:px-4">
              <p className="text-xs font-extrabold text-muted sm:text-sm">Help requests waiting</p>
              <p className="mt-1 font-display text-3xl font-semibold leading-none text-help">{helpWaiting}</p>
            </div>
            <div className="rounded-2xl border border-line bg-white px-3 py-3.5 sm:px-4">
              <p className="text-xs font-extrabold text-muted sm:text-sm">Volunteers on the way</p>
              <p className="mt-1 font-display text-3xl font-semibold leading-none text-blue">{visitsAssigned}</p>
            </div>
            <div className="rounded-2xl border border-line bg-white px-3 py-3.5 sm:px-4">
              <p className="text-xs font-extrabold text-muted sm:text-sm">Not checked in</p>
              <p className="mt-1 font-display text-3xl font-semibold leading-none text-ink">{notCheckedIn}</p>
            </div>
          </div>

          <section className="mt-7" aria-labelledby="visit-list-heading">
            <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="visit-list-heading" className="font-display text-2xl font-semibold">
                  Visit list
                </h2>
                <p className="mt-1 text-sm font-semibold leading-6 text-muted">
                  Priority first. Take one visit at a time and only mark it visited once you have checked.
                </p>
              </div>
              {hasHomes ? <span className="tag bg-white text-muted ring-1 ring-line">{sorted.length} to see</span> : null}
            </div>

            {sorted.length === 0 ? (
              <div className="panel p-7 text-center sm:p-9">
                <span
                  aria-hidden="true"
                  className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-safe-soft text-safe"
                >
                  {hasHomes ? <ShieldCheck className="h-8 w-8" /> : <Home className="h-8 w-8" />}
                </span>
                <h3 className="mt-4 font-display text-2xl font-semibold">
                  {hasHomes ? "Everyone is accounted for" : "No homes on this street yet"}
                </h3>
                <p className="mx-auto mt-2 max-w-lg leading-7 text-muted">
                  {hasHomes
                    ? "Every household on this street is marked safe. If someone’s situation changes, their check-in will appear here live."
                    : "Share the resident check-in link with your neighbours. Homes will appear here as soon as they are added."}
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {sorted.map((household) => (
                  <VolunteerCard
                    key={household.id}
                    mode={mode}
                    code={snapshot.street.joinCode}
                    household={household}
                    onChanged={handleChanged}
                  />
                ))}
              </ul>
            )}
          </section>

          <div className="mt-7 flex items-start gap-3.5 rounded-3xl border border-[#c7d9ea] bg-[#e7f1f9] p-5 sm:p-6">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-blue shadow-sm" aria-hidden="true">
              <UsersRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold">A safe visit</h2>
              <p className="mt-1.5 text-[0.95rem] leading-7 text-muted">
                Only visit if it is safe for you to travel. Knock, introduce yourself and keep a respectful distance.
                Never enter a stranger’s home if you feel unsafe. If someone is in immediate danger, call{" "}
                <strong className="text-ink">999</strong>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

interface VolunteerCardProps {
  mode: DataMode;
  code: string;
  household: Household;
  onChanged: (message: string) => Promise<void>;
}

function VolunteerCard({ mode, code, household, onChanged }: VolunteerCardProps) {
  const state = getHouseholdState(household);
  const meta = STATUS_META[state];
  const checkIn = household.checkIn;
  const visit = household.visit;
  const assigned = visit?.status === "assigned";
  const visited = visit?.status === "visited";

  const [name, setName] = useState(assigned && visit ? visit.volunteerName : "");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<"assigned" | "visited" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accentClass =
    state === "needs_help"
      ? "border-l-help"
      : household.priority
        ? "border-l-amber"
        : "border-l-[#9fb0c1]";

  const badgeClass =
    state === "safe"
      ? "bg-safe-soft text-safe"
      : state === "needs_help"
        ? "bg-help-soft text-help"
        : "bg-muted-soft text-muted";

  async function takeVisit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const volunteerName = name.trim();
    if (!volunteerName) {
      setError("Enter your name so the coordinator knows who is visiting.");
      return;
    }
    setPending("assigned");
    setError(null);
    try {
      await saveVisit(mode, code, {
        householdId: household.id,
        volunteerName,
        status: "assigned",
        note: "",
      });
      await onChanged(`You’re down to visit ${household.displayName}. The coordinator can see your name.`);
    } catch (caught) {
      setError(getErrorMessage(caught, "We couldn't save your visit. Please try again."));
    } finally {
      setPending(null);
    }
  }

  async function markVisited(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !visit) return;
    setPending("visited");
    setError(null);
    try {
      await saveVisit(mode, code, {
        householdId: household.id,
        volunteerName: visit.volunteerName,
        status: "visited",
        note,
      });
      setNote("");
      await onChanged(`${household.displayName} is marked as visited. Thank you for checking in.`);
    } catch (caught) {
      setError(getErrorMessage(caught, "We couldn't mark this visit as done. Please try again."));
    } finally {
      setPending(null);
    }
  }

  return (
    <li className={`rounded-3xl border border-l-[6px] bg-white p-5 shadow-[0_8px_26px_rgba(16,42,67,0.05)] ${accentClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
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
            {assigned ? (
              <span className="tag bg-[#e8f1fa] text-blue ring-1 ring-blue/15">
                <UserCheck aria-hidden="true" className="h-3.5 w-3.5" />
                Volunteer on the way
              </span>
            ) : null}
            {visited ? (
              <span className="tag bg-safe-soft text-safe ring-1 ring-safe/15">
                <Check aria-hidden="true" className="h-3.5 w-3.5" />
                Visit done
              </span>
            ) : null}
          </div>
          <h3 className="mt-2.5 font-display text-[1.5rem] font-semibold leading-tight text-ink">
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
                <span key={need} className="tag bg-help-soft text-help ring-1 ring-help/15">
                  {NEED_LABELS[need]}
                </span>
              ))}
            </div>
            {checkIn.message ? (
              <blockquote className="border-l-[3px] border-help/35 pl-3 text-[0.96rem] leading-6 text-ink/90">
                “{checkIn.message}”
              </blockquote>
            ) : null}
            <p className="text-xs font-semibold text-muted">Checked in at {formatTime(checkIn.createdAt)}</p>
          </>
        ) : null}

        {state === "not_checked_in" ? (
          <p
            className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold leading-6 ${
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
              ? "Priority household and not checked in yet. A knock from a volunteer would help."
              : "Not checked in yet. They may be fine, or they may need a hand."}
          </p>
        ) : null}

        {state === "safe" && checkIn ? (
          <p className="rounded-xl bg-safe-soft px-3 py-2.5 text-sm font-semibold leading-6 text-ink">
            Checked in safe at {formatTime(checkIn.createdAt)}. A coordinator has asked for this visit anyway.
          </p>
        ) : null}

        {household.notes ? (
          <p className="text-sm leading-6 text-muted">
            <span className="font-extrabold text-ink">Coordinator note:</span> {household.notes}
          </p>
        ) : null}
      </div>

      {visit ? (
        <div
          className={`mt-3.5 flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm ${
            visited ? "border-safe/25 bg-safe-soft" : "border-blue/20 bg-[#edf4fb]"
          }`}
        >
          {visited ? (
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-safe" />
          ) : (
            <UserCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue" />
          )}
          <div className="min-w-0">
            <p className="font-extrabold leading-5 text-ink">
              {visited ? `Visited by ${visit.volunteerName}` : `${visit.volunteerName} is visiting`}
            </p>
            <p className="mt-0.5 text-xs font-semibold leading-5 text-muted">
              Updated {formatTime(visit.updatedAt)}
              {visit.note ? ` · “${visit.note}”` : ""}
            </p>
          </div>
        </div>
      ) : null}

      {!visited ? (
        <div className="mt-4 border-t border-line pt-4">
          {assigned && visit ? (
            <form onSubmit={markVisited} className="space-y-3" aria-label={`Mark the visit to ${household.displayName} as visited`}>
              <div>
                <label htmlFor={`visit-note-${household.id}`} className="block text-sm font-extrabold text-ink">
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
                <p id={`visit-note-help-${household.id}`} className="mt-1.5 text-xs font-semibold leading-5 text-muted">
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
                <label htmlFor={`volunteer-name-${household.id}`} className="block text-sm font-extrabold text-ink">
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
                  className="field mt-1.5 min-h-11 py-2.5"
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
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 rounded-xl bg-help-soft px-3.5 py-2.5 text-sm font-bold text-help">
          {error}
        </p>
      ) : null}
    </li>
  );
}
