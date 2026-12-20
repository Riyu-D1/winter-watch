import { DEMO_CENTER, buildSnapshot } from "@/lib/demo-seed";
import { parseCoordinatorPinHeader, verifyHashedPin } from "@/lib/pin";
import { applySnapshotPrivacy } from "@/lib/snapshot-privacy";
import { ALERT_KINDS, CHECK_IN_STATUSES, NEEDS, VISIT_STATUSES } from "@/lib/types";
import type {
  Alert,
  AlertKind,
  CheckIn,
  CheckInStatus,
  DemoDatabase,
  Need,
  Street,
  StreetSnapshot,
  Visit,
  VisitStatus,
} from "@/lib/types";
import { normaliseJoinCode } from "@/lib/validation";
import { getSupabaseAdmin } from "./server";

interface StreetRow {
  id: string;
  name: string;
  join_code: string;
  area: string;
  is_demo: boolean;
  created_at: string;
  coordinator_pin_hash: string | null;
}

interface HouseholdRow {
  id: string;
  street_id: string;
  display_name: string;
  address_label: string;
  lat: number | string;
  lng: number | string;
  priority: boolean;
  notes: string | null;
  created_at: string;
}

interface CheckInRow {
  id: string;
  household_id: string;
  status: string;
  needs: string[] | null;
  message: string | null;
  created_at: string;
}

interface AlertRow {
  id: string;
  street_id: string;
  kind: string;
  message: string;
  started_at: string;
  ended_at: string | null;
}

interface VisitRow {
  id: string;
  household_id: string;
  volunteer_name: string;
  status: string;
  note: string | null;
  updated_at: string;
}

function toStreet(row: StreetRow): Street {
  return {
    id: row.id,
    name: row.name,
    joinCode: row.join_code,
    area: row.area,
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
}

function toNeeds(value: string[] | null | undefined): Need[] {
  if (!Array.isArray(value)) return [];
  const set = new Set(value);
  return NEEDS.filter((need) => set.has(need));
}

function toCheckIn(row: CheckInRow): CheckIn | null {
  if (!CHECK_IN_STATUSES.includes(row.status as CheckInStatus)) return null;
  return {
    id: row.id,
    householdId: row.household_id,
    status: row.status as CheckInStatus,
    needs: toNeeds(row.needs),
    message: row.message ?? "",
    createdAt: row.created_at,
  };
}

function toVisit(row: VisitRow): Visit | null {
  if (!VISIT_STATUSES.includes(row.status as VisitStatus)) return null;
  return {
    id: row.id,
    householdId: row.household_id,
    volunteerName: row.volunteer_name,
    status: row.status as VisitStatus,
    note: row.note ?? "",
    updatedAt: row.updated_at,
  };
}

/**
 * Load a street snapshot.
 *
 * When a coordinator PIN is supplied and matches, the snapshot is unlocked:
 * it includes coordinator notes and full-precision coordinates. Otherwise the
 * snapshot is the public view (notes omitted, coordinates rounded to 3dp).
 * The PIN hash itself is never included in the snapshot.
 */
export async function loadStreetSnapshot(joinCode: string, coordinatorPin?: string | null): Promise<StreetSnapshot | null> {
  const code = normaliseJoinCode(joinCode);
  if (!code) return null;

  const supabase = getSupabaseAdmin();
  const { data: streetData, error: streetError } = await supabase
    .from("streets")
    .select("id, name, join_code, area, is_demo, created_at, coordinator_pin_hash")
    .eq("join_code", code)
    .maybeSingle();

  if (streetError) {
    console.error("Failed to load street", streetError.message);
    throw new Error("We couldn't load this street right now. Please try again.");
  }
  if (!streetData) return null;

  const streetRow = streetData as StreetRow;
  const pin = parseCoordinatorPinHeader(coordinatorPin);
  let unlocked = false;
  if (pin && streetRow.coordinator_pin_hash) {
    try {
      unlocked = await verifyHashedPin(pin, streetRow.coordinator_pin_hash);
    } catch (error) {
      console.error("PIN check failed", error);
      unlocked = false;
    }
  }
  const locked = !streetRow.coordinator_pin_hash;
  const street = toStreet(streetRow);
  const householdQuery = supabase
    .from("households")
    .select("id, street_id, display_name, address_label, lat, lng, priority, notes, created_at")
    .eq("street_id", street.id);

  const alertQuery = supabase
    .from("alerts")
    .select("id, street_id, kind, message, started_at, ended_at")
    .eq("street_id", street.id)
    .order("started_at", { ascending: false });

  const [householdResult, alertResult] = await Promise.all([householdQuery, alertQuery]);
  if (householdResult.error) {
    console.error("Failed to load households", householdResult.error.message);
    throw new Error("We couldn't load the homes on this street. Please try again.");
  }
  if (alertResult.error) {
    console.error("Failed to load alerts", alertResult.error.message);
    throw new Error("We couldn't load alerts for this street. Please try again.");
  }

  const householdRows = (householdResult.data ?? []) as HouseholdRow[];
  const ids = householdRows.map((row) => row.id);

  let checkInRows: CheckInRow[] = [];
  let visitRows: VisitRow[] = [];

  if (ids.length > 0) {
    const [checkInResult, visitResult] = await Promise.all([
      supabase
        .from("check_ins")
        .select("id, household_id, status, needs, message, created_at")
        .in("household_id", ids)
        .order("created_at", { ascending: false }),
      supabase
        .from("visits")
        .select("id, household_id, volunteer_name, status, note, updated_at")
        .in("household_id", ids)
        .order("updated_at", { ascending: false }),
    ]);
    if (checkInResult.error) {
      console.error("Failed to load check-ins", checkInResult.error.message);
      throw new Error("We couldn't load check-ins for this street. Please try again.");
    }
    if (visitResult.error) {
      console.error("Failed to load visits", visitResult.error.message);
      throw new Error("We couldn't load volunteer visits. Please try again.");
    }
    checkInRows = (checkInResult.data ?? []) as CheckInRow[];
    visitRows = (visitResult.data ?? []) as VisitRow[];
  }

  const households: DemoDatabase["households"] = householdRows.map((row) => ({
    id: row.id,
    streetId: row.street_id,
    displayName: row.display_name,
    addressLabel: row.address_label,
    lat: Number(row.lat) || DEMO_CENTER.lat,
    lng: Number(row.lng) || DEMO_CENTER.lng,
    priority: Boolean(row.priority),
    notes: row.notes ?? "",
    createdAt: row.created_at,
  }));

  const alerts: Alert[] = ((alertResult.data ?? []) as AlertRow[])
    .filter((row) => ALERT_KINDS.includes(row.kind as AlertKind))
    .map((row) => ({
      id: row.id,
      streetId: row.street_id,
      kind: row.kind as AlertKind,
      message: row.message,
      startedAt: row.started_at,
      endedAt: row.ended_at,
    }));

  const checkIns = checkInRows.map(toCheckIn).filter((item): item is CheckIn => item !== null);
  const visits = visitRows.map(toVisit).filter((item): item is Visit => item !== null);

  const snapshot: StreetSnapshot = {
    ...buildSnapshot(street, households, checkIns, alerts, visits),
    locked,
    unlocked,
  };
  return applySnapshotPrivacy(snapshot, unlocked);
}
