export const CHECK_IN_STATUSES = ["safe", "needs_help"] as const;
export type CheckInStatus = (typeof CHECK_IN_STATUSES)[number];

export const HOUSEHOLD_STATES = ["safe", "needs_help", "not_checked_in"] as const;
export type HouseholdState = (typeof HOUSEHOLD_STATES)[number];

export const NEEDS = ["heating", "food", "medicine", "lift", "welfare_visit"] as const;
export type Need = (typeof NEEDS)[number];

export const ALERT_KINDS = ["cold_snap", "snow", "power_cut"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export const VISIT_STATUSES = ["assigned", "visited"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export type DataMode = "demo" | "supabase";

export interface Street {
  id: string;
  name: string;
  joinCode: string;
  area: string;
  isDemo: boolean;
  createdAt: string;
  /** Salted hash of the coordinator PIN in shared mode, or null when no PIN is set. Never sent in snapshots. */
  coordinatorPin?: string | null;
}

export interface CheckIn {
  id: string;
  householdId: string;
  status: CheckInStatus;
  needs: Need[];
  message: string;
  createdAt: string;
}

export interface Visit {
  id: string;
  householdId: string;
  volunteerName: string;
  status: VisitStatus;
  note: string;
  updatedAt: string;
}

export interface Household {
  id: string;
  streetId: string;
  displayName: string;
  addressLabel: string;
  lat: number;
  lng: number;
  priority: boolean;
  notes: string;
  createdAt: string;
  checkIn: CheckIn | null;
  visit: Visit | null;
}

export interface Alert {
  id: string;
  streetId: string;
  kind: AlertKind;
  message: string;
  startedAt: string;
  endedAt: string | null;
}

export interface StreetSnapshot {
  street: Street;
  households: Household[];
  alerts: Alert[];
  activeAlert: Alert | null;
  /** True when the street has no coordinator PIN and coordinator changes are refused. */
  locked: boolean;
  /** True only when the snapshot was loaded with a valid coordinator PIN. */
  unlocked: boolean;
}

export interface CreateStreetInput {
  name: string;
  area: string;
}

export interface CreateStreetResult {
  streetId: string;
  joinCode: string;
  /** Shown once when the street is created. It is never returned again. */
  coordinatorPin: string;
}

export interface AddHouseholdInput {
  displayName: string;
  addressLabel?: string;
  lat?: number;
  lng?: number;
}

export interface CheckInInput {
  householdId: string;
  status: CheckInStatus;
  needs: Need[];
  message: string;
}

export interface VisitInput {
  householdId: string;
  volunteerName: string;
  status: VisitStatus;
  note: string;
}

export interface DemoDatabase {
  version: 1;
  streets: Street[];
  households: Omit<Household, "checkIn" | "visit">[];
  checkIns: CheckIn[];
  alerts: Alert[];
  visits: Visit[];
}
