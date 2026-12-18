"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Crosshair,
  HandHeart,
  Home,
  LoaderCircle,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { AlertBanner } from "@/components/AlertBanner";
import { AppHeader } from "@/components/AppHeader";
import { DemoBanner } from "@/components/DemoBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { StreetStateView } from "@/components/StreetStateView";
import { addHousehold, submitCheckIn } from "@/lib/adapter";
import { getErrorMessage } from "@/lib/client";
import { NEED_LABELS, STATUS_META, getHouseholdState } from "@/lib/status";
import type { DataMode, Household, Need, StreetSnapshot } from "@/lib/types";
import { useStreetData } from "@/lib/useStreetData";
import { NEEDS } from "@/lib/types";

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "just now";
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function sortHomesForPicker(homes: Household[]): Household[] {
  return [...homes].sort(
    (a, b) =>
      a.addressLabel.localeCompare(b.addressLabel, "en", { numeric: true, sensitivity: "base" }) ||
      a.displayName.localeCompare(b.displayName, "en", { sensitivity: "base" }),
  );
}

export default function ResidentPage() {
  const params = useParams<{ joinCode: string }>();
  const joinCode = decodeURIComponent(String(params.joinCode ?? ""));
  const { mode, snapshot, status, error, refreshError, refresh } = useStreetData(joinCode);

  return (
    <>
      <AppHeader streetCode={snapshot?.street.joinCode ?? joinCode} activeRole="resident" />
      <DemoBanner mode={mode} isDemoStreet={Boolean(snapshot?.street.isDemo)} />
      {status === "loading" || mode === null ? <StreetStateView kind="loading" /> : null}
      {status === "not_found" ? <StreetStateView kind="not_found" joinCode={joinCode} /> : null}
      {status === "error" ? (
        <StreetStateView kind="error" message={error} onRetry={() => void refresh()} />
      ) : null}
      {snapshot && mode && status === "ready" ? (
        <ResidentView
          key={snapshot.street.joinCode}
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

interface ResidentViewProps {
  mode: DataMode;
  snapshot: StreetSnapshot;
  refresh: () => Promise<void>;
  refreshError: string | null;
}

function ResidentView({ mode, snapshot, refresh, refreshError }: ResidentViewProps) {
  const code = snapshot.street.joinCode;
  const storageKey = `winter-watch:resident:${code}`;
  const [selectedId, setSelectedId] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<"safe" | "help" | null>(null);
  const [notice, setNotice] = useState<{ tone: "safe" | "help"; text: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState("");
  const [addAddress, setAddAddress] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);
  const [addPending, setAddPending] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const homes = useMemo(() => sortHomesForPicker(snapshot.households), [snapshot.households]);
  const selected = snapshot.households.find((household) => household.id === selectedId) ?? null;
  const current = selected?.checkIn ?? null;

  // Remember this device's chosen home so a resident does not re-pick on every visit.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) setSelectedId(saved);
    } catch {
      // Private browsing can block storage; choosing a home still works for this visit.
    }
  }, [storageKey]);

  useEffect(() => {
    if (!selectedId) return;
    if (snapshot.households.some((household) => household.id === selectedId)) return;
    setSelectedId("");
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage failures.
    }
  }, [selectedId, snapshot.households, storageKey]);

  function chooseHome(id: string) {
    setSelectedId(id);
    setHelpOpen(false);
    setNotice(null);
    setActionError(null);
    setFormError(null);
    try {
      if (id) window.localStorage.setItem(storageKey, id);
      else window.localStorage.removeItem(storageKey);
    } catch {
      // Ignore storage failures.
    }
  }

  async function submitSafe() {
    if (!selected || pending) return;
    setPending("safe");
    setActionError(null);
    setNotice(null);
    setFormError(null);
    try {
      await submitCheckIn(mode, code, { householdId: selected.id, status: "safe", needs: [], message: "" });
      await refresh();
      setHelpOpen(false);
      setNotice({ tone: "safe", text: "Thank you. Your street can see that you’re safe." });
    } catch (caught) {
      setActionError(getErrorMessage(caught, "We couldn't send your check-in. Please try again."));
    } finally {
      setPending(null);
    }
  }

  function openHelpForm() {
    if (!selected || pending) return;
    if (helpOpen) {
      setHelpOpen(false);
      setFormError(null);
      return;
    }
    if (current?.status === "needs_help") {
      setNeeds(current.needs);
      setMessage(current.message);
    } else {
      setNeeds([]);
      setMessage("");
    }
    setFormError(null);
    setActionError(null);
    setNotice(null);
    setHelpOpen(true);
  }

  function toggleNeed(need: Need) {
    setNeeds((previous) => (previous.includes(need) ? previous.filter((item) => item !== need) : [...previous, need]));
  }

  async function submitHelp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || pending) return;
    if (needs.length === 0) {
      setFormError("Tick at least one kind of help, or choose “I’m safe” instead.");
      return;
    }
    setPending("help");
    setFormError(null);
    setActionError(null);
    setNotice(null);
    try {
      const orderedNeeds = NEEDS.filter((need) => needs.includes(need));
      await submitCheckIn(mode, code, {
        householdId: selected.id,
        status: "needs_help",
        needs: orderedNeeds,
        message,
      });
      await refresh();
      setHelpOpen(false);
      setNotice({
        tone: "help",
        text: "Your request for help has been sent. Your coordinator and volunteers can see it straight away.",
      });
    } catch (caught) {
      setFormError(getErrorMessage(caught, "We couldn't send your request. Please try again."));
    } finally {
      setPending(null);
    }
  }

  function useMyLocation() {
    setLocationMsg(null);
    if (!("geolocation" in navigator)) {
      setLocationMsg("This device can't share a location. We'll place your home near the middle of the street.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocating(false);
        setLocationMsg("Location added. It is only used to place your pin on the street map.");
      },
      () => {
        setLocating(false);
        setLocationMsg("Location wasn't shared. We'll place your home near the middle of the street instead.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }

  async function submitAddHome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addPending) return;
    if (!addName.trim()) {
      setAddError("Enter a home name, such as “28” or “Flat 3”.");
      return;
    }
    setAddPending(true);
    setAddError(null);
    try {
      const householdId = await addHousehold(mode, code, {
        displayName: addName,
        addressLabel: addAddress.trim() || addName,
        ...(coords ?? {}),
      });
      await refresh();
      chooseHome(householdId);
      setShowAdd(false);
      setAddName("");
      setAddAddress("");
      setCoords(null);
      setLocationMsg(null);
    } catch (caught) {
      setAddError(getErrorMessage(caught, "We couldn't add your home. Please try again."));
    } finally {
      setAddPending(false);
    }
  }

  return (
    <main id="main" className="flex-1 py-7 lg:py-10">
      <div className="wrap">
        <AlertBanner alert={snapshot.activeAlert} streetName={snapshot.street.name} showWhenInactive />

        <div className="mt-7">
          <p className="eyebrow">Resident check-in</p>
          <h1 className="mt-1.5 font-display text-[2.2rem] font-semibold leading-[1.05] sm:text-[2.8rem]">
            How is everyone on {snapshot.street.name}?
          </h1>
          <p className="mt-3 max-w-2xl text-[1.04rem] leading-8 text-muted">
            Choose your home, then tell your street how you are. There is no account and no password, and you can
            change your answer at any time.
          </p>
        </div>

        {refreshError ? (
          <div
            role="alert"
            className="mt-5 flex flex-col gap-3 rounded-2xl border border-help/25 bg-help-soft px-4 py-3.5 text-sm font-bold text-help sm:flex-row sm:items-center sm:justify-between"
          >
            <span>Live update problem: {refreshError}</span>
            <button type="button" onClick={() => void refresh()} className="btn btn-secondary btn-sm self-start sm:self-auto">
              Refresh now
            </button>
          </div>
        ) : null}

        <div className="mt-6 grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:items-start">
          <div>
            {!selected ? (
              <section className="panel p-5 sm:p-7" aria-labelledby="choose-home-heading">
                <div className="flex items-start gap-3.5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-mist text-blue" aria-hidden="true">
                    <Home className="h-6 w-6" />
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-blue">Step 1 of 2</p>
                    <h2 id="choose-home-heading" className="mt-0.5 font-display text-[1.75rem] font-semibold leading-tight">
                      Which home are you checking in for?
                    </h2>
                    <p className="mt-2 leading-7 text-muted">
                      Pick your address from the street list. If it is not there, add it in a few seconds.
                    </p>
                  </div>
                </div>

                {homes.length > 0 ? (
                  <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                    {homes.map((home) => (
                      <li key={home.id}>
                        <button
                          type="button"
                          onClick={() => chooseHome(home.id)}
                          className="group flex min-h-[76px] w-full items-center gap-3.5 rounded-2xl border-2 border-line bg-white px-4 py-3 text-left transition hover:border-blue hover:bg-frost"
                        >
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-mist text-blue">
                            <Home aria-hidden="true" className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-lg font-extrabold leading-tight text-ink">{home.addressLabel}</span>
                            <span className="mt-0.5 block truncate text-sm font-semibold text-muted">{home.displayName}</span>
                          </span>
                          <ChevronRight
                            aria-hidden="true"
                            className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-blue"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="mt-6 rounded-2xl border border-dashed border-line bg-frost p-6 text-center">
                    <p className="font-extrabold text-ink">No homes have been added to this street yet.</p>
                    <p className="mt-1 text-muted">Add yours below to be the first.</p>
                  </div>
                )}

                <div className="mt-5 border-t border-line pt-5">
                  {!showAdd ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdd(true);
                        setAddError(null);
                      }}
                      className="btn btn-secondary"
                      aria-expanded={false}
                      aria-controls="add-home-form"
                    >
                      <Plus aria-hidden="true" className="h-5 w-5" />
                      I don&apos;t see my home — add it
                    </button>
                  ) : (
                    <form
                      id="add-home-form"
                      onSubmit={submitAddHome}
                      className="rise-in rounded-2xl border border-line bg-frost p-4 sm:p-5"
                      aria-label="Add your home"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-xl font-semibold">Add your home</h3>
                          <p className="mt-1 text-sm leading-6 text-muted">
                            Keep it simple: a house number or flat name is enough.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAdd(false);
                            setAddError(null);
                            setLocationMsg(null);
                          }}
                          className="btn btn-ghost btn-sm px-3"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label htmlFor="add-home-name" className="block text-sm font-extrabold text-ink">
                            Home name
                          </label>
                          <input
                            id="add-home-name"
                            value={addName}
                            onChange={(event) => setAddName(event.target.value)}
                            placeholder="e.g. 28 or Flat 3"
                            autoComplete="off"
                            maxLength={60}
                            required
                            className="field mt-2"
                          />
                        </div>
                        <div>
                          <label htmlFor="add-address" className="block text-sm font-extrabold text-ink">
                            Address on the street <span className="font-semibold text-muted">(optional)</span>
                          </label>
                          <input
                            id="add-address"
                            value={addAddress}
                            onChange={(event) => setAddAddress(event.target.value)}
                            placeholder="e.g. 28 Elm Street"
                            autoComplete="street-address"
                            maxLength={80}
                            className="field mt-2"
                          />
                        </div>
                      </div>

                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={useMyLocation}
                          disabled={locating}
                          className="btn btn-secondary btn-sm"
                        >
                          {locating ? (
                            <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                          ) : (
                            <Crosshair aria-hidden="true" className="h-4 w-4" />
                          )}
                          {coords ? "Location added" : locating ? "Finding location…" : "Use my location (optional)"}
                        </button>
                        {locationMsg ? (
                          <p role="status" className="mt-2 text-sm font-semibold leading-6 text-muted">
                            {locationMsg}
                          </p>
                        ) : (
                          <p className="mt-2 text-sm font-semibold leading-6 text-muted">
                            Without a location, your home is placed near the street centre on the map. Please don&apos;t
                            enter phone numbers or medical details.
                          </p>
                        )}
                      </div>

                      {addError ? (
                        <p role="alert" className="mt-3 rounded-xl bg-help-soft px-3.5 py-2.5 text-sm font-bold text-help">
                          {addError}
                        </p>
                      ) : null}

                      <button type="submit" disabled={addPending} className="btn btn-primary mt-4">
                        {addPending ? (
                          <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus aria-hidden="true" className="h-4 w-4" />
                        )}
                        {addPending ? "Adding your home…" : "Add my home"}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            ) : (
              <section className="panel overflow-hidden" aria-labelledby="check-in-heading">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line px-5 py-5 sm:px-7">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-navy text-white" aria-hidden="true">
                      <Home className="h-6 w-6" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-blue">Checking in for</p>
                      <h2 id="check-in-heading" className="truncate font-display text-[1.7rem] font-semibold leading-tight">
                        {selected.addressLabel}
                      </h2>
                      <p className="truncate text-sm font-semibold text-muted">{selected.displayName}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => chooseHome("")} className="btn btn-ghost btn-sm">
                    <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                    Change home
                  </button>
                </div>

                <div className="p-5 sm:p-7">
                  {notice ? (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`mb-5 flex items-start gap-3 rounded-2xl border-2 p-4 ${
                        notice.tone === "safe"
                          ? "border-safe/30 bg-safe-soft text-safe"
                          : "border-help/25 bg-help-soft text-help"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white ${
                          notice.tone === "safe" ? "bg-safe" : "bg-help"
                        }`}
                      >
                        {notice.tone === "safe" ? <Check className="h-5 w-5" /> : <HandHeart className="h-5 w-5" />}
                      </span>
                      <p className="pt-1 text-[1.02rem] font-extrabold leading-7">{notice.text}</p>
                    </div>
                  ) : null}

                  {actionError ? (
                    <p role="alert" className="mb-5 rounded-2xl bg-help-soft px-4 py-3 text-sm font-bold text-help">
                      {actionError}
                    </p>
                  ) : null}

                  <h3 className="font-display text-2xl font-semibold">How are you doing right now?</h3>
                  <p className="mt-1.5 leading-7 text-muted">Choose one. You can change it later if things change.</p>

                  <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => void submitSafe()}
                      disabled={pending !== null || addPending}
                      aria-pressed={current?.status === "safe"}
                      className={`flex min-h-[96px] w-full items-center gap-4 rounded-[22px] border-2 bg-safe px-5 py-4 text-left text-white shadow-[0_12px_28px_rgba(23,107,77,0.24)] transition hover:-translate-y-0.5 hover:bg-[#125a40] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${
                        current?.status === "safe" ? "border-white ring-4 ring-safe/30 ring-offset-2 ring-offset-white" : "border-safe"
                      }`}
                    >
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15" aria-hidden="true">
                        {pending === "safe" ? (
                          <LoaderCircle className="h-6 w-6 animate-spin" />
                        ) : (
                          <ShieldCheck className="h-7 w-7" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-[1.7rem] font-semibold leading-tight">
                          {pending === "safe" ? "Sending…" : "I’m safe"}
                        </span>
                        <span className="mt-0.5 block text-sm font-semibold leading-5 text-white/85">
                          I&apos;m okay and don&apos;t need anything right now
                        </span>
                      </span>
                      {current?.status === "safe" ? <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" /> : null}
                    </button>

                    <button
                      type="button"
                      onClick={openHelpForm}
                      disabled={pending !== null || addPending}
                      aria-pressed={current?.status === "needs_help"}
                      aria-expanded={helpOpen}
                      aria-controls="help-form"
                      className={`flex min-h-[96px] w-full items-center gap-4 rounded-[22px] border-2 bg-help px-5 py-4 text-left text-white shadow-[0_12px_28px_rgba(180,35,24,0.22)] transition hover:-translate-y-0.5 hover:bg-[#981d13] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 ${
                        current?.status === "needs_help" ? "border-white ring-4 ring-help/30 ring-offset-2 ring-offset-white" : "border-help"
                      }`}
                    >
                      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15" aria-hidden="true">
                        <HandHeart className="h-7 w-7" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-[1.7rem] font-semibold leading-tight">I need help</span>
                        <span className="mt-0.5 block text-sm font-semibold leading-5 text-white/85">
                          Ask a neighbour for a hand with something
                        </span>
                      </span>
                      {current?.status === "needs_help" ? <CheckCircle2 aria-hidden="true" className="h-6 w-6 shrink-0" /> : null}
                    </button>
                  </div>

                  <p className="mt-3 text-sm font-semibold leading-6 text-muted">
                    Your coordinator and volunteers on this street can see your answer. In a life-threatening
                    emergency, call 999.
                  </p>

                  {current ? (
                    <div
                      className={`mt-5 rounded-2xl border p-4 ${
                        current.status === "safe" ? "border-safe/25 bg-safe-soft" : "border-help/25 bg-help-soft"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-white ${
                            current.status === "safe" ? "bg-safe" : "bg-help"
                          }`}
                        >
                          {current.status === "safe" ? <Check className="h-5 w-5" /> : <HandHeart className="h-5 w-5" />}
                        </span>
                        <div className="min-w-0">
                          <p className="font-extrabold text-ink">
                            Your last answer: {current.status === "safe" ? "I’m safe" : "I need help"}
                          </p>
                          <p className="mt-0.5 text-sm font-semibold text-muted">
                            Sent at {formatTime(current.createdAt)}. You can update it above.
                          </p>
                          {current.status === "needs_help" ? (
                            <>
                              <div className="mt-2.5 flex flex-wrap gap-1.5">
                                {current.needs.map((need) => (
                                  <span key={need} className="tag bg-white text-help ring-1 ring-help/15">
                                    {NEED_LABELS[need]}
                                  </span>
                                ))}
                              </div>
                              {current.message ? (
                                <p className="mt-2.5 rounded-xl bg-white/75 px-3 py-2 text-[0.95rem] leading-6 text-ink">
                                  “{current.message}”
                                </p>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-5 rounded-2xl border border-dashed border-line bg-frost px-4 py-3 text-sm font-semibold text-muted">
                      You haven&apos;t checked in yet. Choose <strong className="text-ink">I&apos;m safe</strong> or{" "}
                      <strong className="text-ink">I need help</strong> above.
                    </p>
                  )}

                  {helpOpen ? (
                    <form
                      id="help-form"
                      onSubmit={submitHelp}
                      className="rise-in mt-5 rounded-[22px] border-2 border-help/20 bg-help-soft/60 p-5 sm:p-6"
                      aria-label="Tell your street what help you need"
                    >
                      <fieldset>
                        <legend className="font-display text-[1.55rem] font-semibold leading-tight">
                          What would help most?
                        </legend>
                        <p className="mt-1.5 text-sm font-semibold leading-6 text-muted">
                          Tick everything you need. A volunteer will see it as soon as you send it.
                        </p>
                        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                          {NEEDS.map((need) => {
                            const checked = needs.includes(need);
                            return (
                              <label
                                key={need}
                                className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-3 text-[1.02rem] font-extrabold transition ${
                                  checked
                                    ? "border-blue bg-white text-ink shadow-[0_4px_14px_rgba(27,79,138,0.1)]"
                                    : "border-transparent bg-white/75 text-ink hover:border-line"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  name="needs"
                                  value={need}
                                  checked={checked}
                                  onChange={() => toggleNeed(need)}
                                  className="h-6 w-6 shrink-0 rounded"
                                />
                                <span>{NEED_LABELS[need]}</span>
                              </label>
                            );
                          })}
                        </div>
                      </fieldset>

                      <div className="mt-5">
                        <label htmlFor="help-message" className="block text-base font-extrabold text-ink">
                          Anything else your street should know?{" "}
                          <span className="font-semibold text-muted">(optional)</span>
                        </label>
                        <textarea
                          id="help-message"
                          value={message}
                          onChange={(event) => setMessage(event.target.value)}
                          rows={3}
                          maxLength={500}
                          placeholder="For example: the heating has been off since this morning."
                          className="field mt-2 resize-y"
                          aria-describedby="help-privacy help-count"
                        />
                        <div className="mt-1.5 flex items-start justify-between gap-4">
                          <p id="help-privacy" className="text-sm font-semibold leading-6 text-muted">
                            Please don&apos;t include phone numbers, passwords or medical details. Your coordinator and
                            volunteers can read this note.
                          </p>
                          <span id="help-count" className="shrink-0 text-xs font-bold text-muted">
                            {message.length}/500
                          </span>
                        </div>
                      </div>

                      {formError ? (
                        <p role="alert" className="mt-4 rounded-xl bg-white px-3.5 py-2.5 text-sm font-bold text-help">
                          {formError}
                        </p>
                      ) : null}

                      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
                        <button type="submit" disabled={pending !== null} className="btn btn-danger btn-lg w-full sm:w-auto">
                          {pending === "help" ? (
                            <LoaderCircle aria-hidden="true" className="h-5 w-5 animate-spin" />
                          ) : (
                            <HandHeart aria-hidden="true" className="h-5 w-5" />
                          )}
                          {pending === "help" ? "Sending your request…" : "Send my request for help"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setHelpOpen(false);
                            setFormError(null);
                          }}
                          disabled={pending === "help"}
                          className="btn btn-secondary btn-lg w-full sm:w-auto"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : null}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-5" aria-label="Helpful information">
            <div className="panel p-5 sm:p-6">
              <h2 className="font-display text-2xl font-semibold">What happens next?</h2>
              <ol className="mt-4 space-y-4">
                <li className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-safe-soft font-extrabold text-safe">
                    1
                  </span>
                  <p className="text-[0.97rem] leading-7 text-muted">
                    <strong className="text-ink">Your answer appears live</strong> on your coordinator&apos;s map and
                    volunteer list.
                  </p>
                </li>
                <li className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-help-soft font-extrabold text-help">
                    2
                  </span>
                  <p className="text-[0.97rem] leading-7 text-muted">
                    <strong className="text-ink">If you need help</strong>, a volunteer can take your visit and knock
                    on your door.
                  </p>
                </li>
                <li className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mist font-extrabold text-blue">
                    3
                  </span>
                  <p className="text-[0.97rem] leading-7 text-muted">
                    <strong className="text-ink">If things change</strong>, come back and choose a different answer.
                    Only your latest check-in counts.
                  </p>
                </li>
              </ol>
            </div>

            <div className="rounded-3xl border border-[#c7d9ea] bg-[#e7f1f9] p-5 sm:p-6">
              <h2 className="font-display text-xl font-semibold">Need urgent medical help?</h2>
              <p className="mt-2 text-[0.95rem] leading-7 text-muted">
                Winter Watch is for neighbourly help. If someone&apos;s life is at risk, call{" "}
                <strong className="text-ink">999</strong> straight away.
              </p>
            </div>

            <div className="rounded-3xl border border-line bg-white/65 p-5 text-sm leading-6 text-muted sm:p-6">
              <h2 className="font-display text-xl font-semibold text-ink">Your privacy</h2>
              <p className="mt-2">
                We ask for a home name, an optional address label and what kind of help you need. No phone numbers,
                emails or medical details are needed.
              </p>
              <p className="mt-2 font-bold text-ink">
                Households: {STATUS_META.not_checked_in.label} is never treated as “safe”. A coordinator will check.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
