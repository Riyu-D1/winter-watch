import type { Alert, AlertKind, CheckIn, Household, HouseholdState, Need, Visit, VisitStatus } from "./types";

export interface StatusMeta {
  label: string;
  shortLabel: string;
  glyph: string;
  /** Solid pin and badge colour. Always paired with text and an icon. */
  color: string;
  softBg: string;
  textClass: string;
  borderClass: string;
}

export const STATUS_META: Record<HouseholdState, StatusMeta> = {
  safe: {
    label: "Safe",
    shortLabel: "I'm safe",
    glyph: "✓",
    color: "#176b4d",
    softBg: "#e7f5ef",
    textClass: "text-safe",
    borderClass: "border-safe",
  },
  needs_help: {
    label: "Needs help",
    shortLabel: "I need help",
    glyph: "!",
    color: "#b42318",
    softBg: "#fdecea",
    textClass: "text-help",
    borderClass: "border-help",
  },
  not_checked_in: {
    label: "Not checked in",
    shortLabel: "Not checked in yet",
    glyph: "?",
    color: "#5c6f82",
    softBg: "#eef2f6",
    textClass: "text-muted",
    borderClass: "border-muted",
  },
};

export const NEED_LABELS: Record<Need, string> = {
  heating: "Heating",
  food: "Food",
  medicine: "Medicine",
  lift: "A lift",
  welfare_visit: "A welfare visit",
};

export const ALERT_META: Record<AlertKind, { label: string; message: string }> = {
  cold_snap: {
    label: "Cold snap",
    message: "Cold snap alert",
  },
  snow: {
    label: "Snow",
    message: "Snow alert",
  },
  power_cut: {
    label: "Power cut",
    message: "Power cut alert",
  },
};

type ActiveAlertRef = Pick<Alert, "startedAt"> | null | undefined;

function answeredBeforeAlert(checkIn: Pick<CheckIn, "createdAt">, activeAlert: ActiveAlertRef): boolean {
  if (!activeAlert) return false;
  const started = Date.parse(activeAlert.startedAt);
  if (Number.isNaN(started)) return false;
  const answered = Date.parse(checkIn.createdAt);
  // A check-in from before the alert started does not count for the alert.
  // On an exact same-millisecond tie the check-in is treated as made for the alert.
  return Number.isNaN(answered) || answered < started;
}

/**
 * Derive a household's state from its latest check-in.
 *
 * Check-ins are scoped to the current alert: while an alert is active, a
 * "safe" check-in made before it started counts as not checked in, so the
 * street knows to check again. A request for help always persists.
 */
export function getHouseholdState(household: Pick<Household, "checkIn">, activeAlert?: ActiveAlertRef): HouseholdState {
  const checkIn = household.checkIn;
  if (!checkIn) return "not_checked_in";
  if (checkIn.status === "needs_help") return "needs_help";
  if (answeredBeforeAlert(checkIn, activeAlert)) return "not_checked_in";
  return "safe";
}

/** True when the household said it was safe, but only before the current alert began. */
export function isSafeCheckInBeforeAlert(household: Pick<Household, "checkIn">, activeAlert?: ActiveAlertRef): boolean {
  return Boolean(household.checkIn && household.checkIn.status === "safe" && answeredBeforeAlert(household.checkIn, activeAlert));
}

/**
 * True when a visit belongs to an older check-in and should not count for the
 * current one. A visit recorded before the latest check-in is stale. On an
 * exact same-millisecond tie, a finished visit is treated as belonging to the
 * older request, while a freshly assigned visit belongs to the new one.
 */
export function isVisitStale(
  visit: Pick<Visit, "updatedAt" | "status"> | null | undefined,
  checkIn: Pick<CheckIn, "createdAt"> | null | undefined,
): boolean {
  if (!visit || !checkIn) return false;
  const visitTime = Date.parse(visit.updatedAt);
  const checkInTime = Date.parse(checkIn.createdAt);
  if (Number.isNaN(visitTime) || Number.isNaN(checkInTime)) return false;
  if (visitTime < checkInTime) return true;
  return visitTime === checkInTime && visit.status === "visited";
}

export function getHouseholdStatus(household: Pick<Household, "checkIn">): HouseholdState {
  return getHouseholdState(household);
}

export interface StreetCounts {
  safe: number;
  needsHelp: number;
  notCheckedIn: number;
  total: number;
}

export function countStatuses(households: Pick<Household, "checkIn">[], activeAlert?: ActiveAlertRef): StreetCounts {
  const counts: StreetCounts = { safe: 0, needsHelp: 0, notCheckedIn: 0, total: households.length };
  for (const household of households) {
    const state = getHouseholdState(household, activeAlert);
    if (state === "safe") counts.safe += 1;
    else if (state === "needs_help") counts.needsHelp += 1;
    else counts.notCheckedIn += 1;
  }
  return counts;
}

function timeValue(iso: string | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Most urgent first: needs help, then priority not checked in, then everyone else not checked in. */
export function compareCoordinatorHouseholds(a: Household, b: Household, activeAlert?: ActiveAlertRef): number {
  const stateA = getHouseholdState(a, activeAlert);
  const stateB = getHouseholdState(b, activeAlert);
  const rank = (h: Household, state: HouseholdState) => {
    if (state === "needs_help") return 0;
    if (state === "not_checked_in" && h.priority) return 1;
    if (state === "not_checked_in") return 2;
    return 3;
  };

  const rankDiff = rank(a, stateA) - rank(b, stateB);
  if (rankDiff !== 0) return rankDiff;

  if (stateA === "needs_help" && stateB === "needs_help") {
    const checkInDiff = timeValue(b.checkIn?.createdAt) - timeValue(a.checkIn?.createdAt);
    if (checkInDiff !== 0) return checkInDiff;
  }

  if (stateA === "safe" && stateB === "safe") {
    const priorityDiff = Number(b.priority) - Number(a.priority);
    if (priorityDiff !== 0) return priorityDiff;
  }

  return a.displayName.localeCompare(b.displayName, "en", { sensitivity: "base" });
}

export function sortHouseholdsForCoordinator(households: Household[], activeAlert?: ActiveAlertRef): Household[] {
  return [...households].sort((a, b) => compareCoordinatorHouseholds(a, b, activeAlert));
}

export function needsVisit(household: Pick<Household, "checkIn">, activeAlert?: ActiveAlertRef): boolean {
  const state = getHouseholdState(household, activeAlert);
  return state === "needs_help" || state === "not_checked_in";
}

function volunteerGroup(household: Household, activeAlert?: ActiveAlertRef): number {
  const state = getHouseholdState(household, activeAlert);
  const visited = household.visit?.status === "visited";

  if (state === "needs_help") {
    if (visited) return household.priority ? 4 : 5;
    return household.priority ? 0 : 2;
  }
  if (state === "not_checked_in") {
    if (visited) return household.priority ? 6 : 7;
    return household.priority ? 1 : 3;
  }
  // Safe households only appear when a coordinator has assigned a visit.
  return 8;
}

/**
 * Volunteer queue, priority first:
 *   priority help requests, priority households not checked in,
 *   other help requests, other unchecked households, then completed visits.
 * Unassigned visits come before assigned ones, and newer help requests come
 * first within the same group. Safe households with no visit are excluded.
 */
export function sortHouseholdsForVolunteer(households: Household[], activeAlert?: ActiveAlertRef): Household[] {
  return households
    .filter((household) => needsVisit(household, activeAlert) || household.visit?.status === "assigned")
    .sort((a, b) => {
      const groupDiff = volunteerGroup(a, activeAlert) - volunteerGroup(b, activeAlert);
      if (groupDiff !== 0) return groupDiff;

      const aAssigned = a.visit?.status === "assigned";
      const bAssigned = b.visit?.status === "assigned";
      if (aAssigned !== bAssigned) return aAssigned ? 1 : -1;

      const group = volunteerGroup(a, activeAlert);
      if (group <= 2) {
        const checkInDiff = timeValue(b.checkIn?.createdAt) - timeValue(a.checkIn?.createdAt);
        if (checkInDiff !== 0) return checkInDiff;
      }

      return a.displayName.localeCompare(b.displayName, "en", { sensitivity: "base" });
    });
}

/** Pick the active alert, preferring the most recently started open alert. */
export function getActiveAlert<T extends { endedAt: string | null; startedAt: string }>(alerts: T[]): T | null {
  const active = alerts
    .filter((alert) => alert.endedAt === null)
    .sort((a, b) => timeValue(b.startedAt) - timeValue(a.startedAt));
  return active[0] ?? null;
}

export function formatAlertTitle(kind: AlertKind, streetName: string): string {
  return `${ALERT_META[kind].message} for ${streetName}`;
}

export interface VisitRequest {
  volunteerName: string;
  status: VisitStatus;
  /** True only when the caller has proven coordinator rights (valid PIN). */
  assignedByCoordinator?: boolean;
}

export interface VisitConflict {
  kind: "taken" | "already_visited";
  /** The volunteer who currently holds the visit. */
  heldBy: string;
  heldStatus: VisitStatus;
}

function sameVolunteer(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Work out whether a visit request clashes with the active visit on a home.
 *
 * - Nobody can take a visit that is already assigned to someone else; the
 *   caller gets a conflict naming who has it. The coordinator can reassign.
 * - A visit that has already been marked visited cannot be taken again.
 * - The volunteer who holds a visit may complete it (or overwrite their name).
 */
export function getVisitConflict(
  request: VisitRequest,
  existing: Pick<Visit, "status" | "volunteerName"> | null | undefined,
): VisitConflict | null {
  if (!existing) return null;
  const mine = sameVolunteer(existing.volunteerName, request.volunteerName);
  const coordinator = Boolean(request.assignedByCoordinator);

  if (request.status === "assigned") {
    if (existing.status === "visited") {
      return { kind: "already_visited", heldBy: existing.volunteerName, heldStatus: "visited" };
    }
    if (!mine && !coordinator) {
      return { kind: "taken", heldBy: existing.volunteerName, heldStatus: "assigned" };
    }
    return null;
  }

  // A volunteer marking a visit as done must be the person who holds it.
  if (mine || coordinator) return null;
  return { kind: "taken", heldBy: existing.volunteerName, heldStatus: existing.status };
}

/** Friendly explanation for a visit conflict, naming who has the visit. */
export function formatVisitConflict(conflict: VisitConflict, householdName: string): string {
  if (conflict.kind === "already_visited") {
    return "This visit has already been marked as visited.";
  }
  if (conflict.heldStatus === "assigned") {
    return `${conflict.heldBy} is already visiting ${householdName}. Ask the coordinator to reassign it if you can help.`;
  }
  return `${householdName} was already visited by ${conflict.heldBy}. Refresh to see the latest update.`;
}
