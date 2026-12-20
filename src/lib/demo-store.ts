import { ApiRequestError } from "./client";
import {
  DEMO_CENTER,
  DEMO_JOIN_CODE,
  DEMO_PIN,
  buildSnapshot,
  createDemoSeed,
  getStreetCenter,
} from "./demo-seed";
import { MAX_HOUSEHOLDS_PER_STREET, STREET_FULL_MESSAGE } from "./limits";
import { isPinFormat, makePin, safeEqual } from "./pin";
import { applySnapshotPrivacy } from "./snapshot-privacy";
import { formatAlertTitle, formatVisitConflict, getVisitConflict, isVisitStale } from "./status";
import {
  InputError,
  makeId,
  makeJoinCode,
  normaliseJoinCode,
  parseAddHousehold,
  parseAlertInput,
  parseCheckInInput,
  parseCreateStreet,
  parsePriorityInput,
  parseVisitInput,
} from "./validation";
import type {
  AddHouseholdInput,
  Alert,
  CheckInInput,
  CreateStreetInput,
  CreateStreetResult,
  DemoDatabase,
  Street,
  StreetSnapshot,
  VisitInput,
} from "./types";

export const DEMO_STORAGE_KEY = "winter-watch:demo:v1";
export const DEMO_CHANNEL_NAME = "winter-watch:demo-updates";

let memoryDb: DemoDatabase | null = null;

function isDatabase(value: unknown): value is DemoDatabase {
  if (!value || typeof value !== "object") return false;
  const db = value as Partial<DemoDatabase>;
  return (
    db.version === 1 &&
    Array.isArray(db.streets) &&
    Array.isArray(db.households) &&
    Array.isArray(db.checkIns) &&
    Array.isArray(db.alerts) &&
    Array.isArray(db.visits)
  );
}

function mergeDemoSeed(db: DemoDatabase): DemoDatabase {
  if (db.streets.some((street) => street.id === "demo-street")) {
    // Demo stores saved before coordinator PINs existed get the sample PIN added.
    const needsPin = db.streets.some((street) => street.id === "demo-street" && !street.coordinatorPin);
    if (!needsPin) return db;
    return {
      ...db,
      streets: db.streets.map((street) =>
        street.id === "demo-street" ? { ...street, coordinatorPin: DEMO_PIN } : street,
      ),
    };
  }
  const fresh = createDemoSeed();
  const demoId = "demo-street";
  return {
    ...db,
    streets: [...db.streets, ...fresh.streets],
    households: [...db.households.filter((h) => h.streetId !== demoId), ...fresh.households],
    checkIns: [...db.checkIns.filter((c) => !fresh.households.some((h) => h.id === c.householdId)), ...fresh.checkIns],
    alerts: [...db.alerts.filter((a) => a.streetId !== demoId), ...fresh.alerts],
    visits: [...db.visits.filter((v) => !fresh.households.some((h) => h.id === v.householdId)), ...fresh.visits],
  };
}

function loadDb(): DemoDatabase {
  if (typeof window === "undefined") {
    if (!memoryDb) memoryDb = createDemoSeed();
    return memoryDb;
  }

  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isDatabase(parsed)) {
        const merged = mergeDemoSeed(parsed);
        memoryDb = merged;
        if (merged !== parsed) persist(merged);
        return merged;
      }
    }
  } catch {
    // A blocked or corrupt store falls back to in-memory demo data below.
  }

  if (!memoryDb) memoryDb = createDemoSeed();
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(memoryDb));
  } catch {
    // Storage can be unavailable in private browsing; in-memory still works for this tab.
  }
  return memoryDb;
}

function persist(db: DemoDatabase) {
  memoryDb = db;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
  } catch {
    throw new Error("This browser couldn't save your changes. Check that site storage is enabled and try again.");
  }
}

export function notifyDemoUpdate(streetId: string) {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  try {
    const channel = new BroadcastChannel(DEMO_CHANNEL_NAME);
    channel.postMessage({ type: "winter-watch:update", streetId, at: Date.now() });
    // Close just after the message is dispatched so the update can never be dropped.
    window.setTimeout(() => channel.close(), 250);
  } catch {
    // The storage event listener in useStreetData still covers other tabs.
  }
}

/** Listen for demo updates from other tabs. Returns an unsubscribe function. */
export function subscribeDemoUpdates(streetId: string, listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  let channel: BroadcastChannel | null = null;
  const onMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; streetId?: string } | null;
    if (data?.type === "winter-watch:update" && data.streetId === streetId) listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === DEMO_STORAGE_KEY) listener();
  };

  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(DEMO_CHANNEL_NAME);
      channel.addEventListener("message", onMessage);
    }
  } catch {
    channel = null;
  }
  window.addEventListener("storage", onStorage);

  return () => {
    if (channel) {
      channel.removeEventListener("message", onMessage);
      channel.close();
    }
    window.removeEventListener("storage", onStorage);
  };
}

function findStreet(db: DemoDatabase, joinCode: string) {
  const code = normaliseJoinCode(joinCode);
  return db.streets.find((street) => street.joinCode === code) ?? null;
}

/** True when the PIN matches this street's stored demo PIN (plain value kept locally). */
export function isDemoCoordinator(street: Street, pin?: string | null): boolean {
  const stored = street.coordinatorPin;
  if (!stored || stored.startsWith("pbkdf2$") || !isPinFormat(pin)) return false;
  return safeEqual(pin as string, stored);
}

function requireDemoCoordinator(street: Street, pin?: string | null): void {
  if (!street.coordinatorPin) {
    throw new ApiRequestError(
      "This street has no coordinator PIN, so coordinator changes are locked. Create a new street to get a PIN.",
      403,
      { code: "street_locked" },
    );
  }
  if (!pin || !isPinFormat(pin)) {
    throw new ApiRequestError("Enter the 6-digit coordinator PIN to make this change.", 401, { code: "pin_missing" });
  }
  if (!isDemoCoordinator(street, pin)) {
    throw new ApiRequestError("That coordinator PIN is not right. Check it and try again.", 401, { code: "pin_wrong" });
  }
}

/**
 * Build the snapshot for a street. Without a valid coordinator PIN this is the
 * public view: coordinator notes are omitted and coordinates are rounded to 3dp.
 */
export function getDemoSnapshot(joinCode: string, pin?: string | null): StreetSnapshot | null {
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) return null;

  const householdRows = db.households.filter((household) => household.streetId === street.id);
  const householdIds = new Set(householdRows.map((household) => household.id));
  const unlocked = isDemoCoordinator(street, pin);

  const base: StreetSnapshot = {
    ...buildSnapshot(
      street,
      householdRows,
      db.checkIns.filter((checkIn) => householdIds.has(checkIn.householdId)),
      db.alerts.filter((alert) => alert.streetId === street.id),
      db.visits.filter((visit) => householdIds.has(visit.householdId)),
    ),
    locked: !street.coordinatorPin,
    unlocked,
  };
  return applySnapshotPrivacy(base, unlocked);
}

function commit(db: DemoDatabase, streetId: string) {
  persist(db);
  notifyDemoUpdate(streetId);
}

export function createDemoStreet(raw: unknown): CreateStreetResult {
  const input: CreateStreetInput = parseCreateStreet(raw);
  const db = loadDb();
  let joinCode = makeJoinCode(input.area);
  while (db.streets.some((street) => street.joinCode === joinCode)) joinCode = makeJoinCode(input.area);

  const coordinatorPin = makePin();
  const street = {
    id: makeId("street"),
    name: input.name,
    joinCode,
    area: input.area,
    isDemo: false,
    createdAt: new Date().toISOString(),
    coordinatorPin,
  };
  commit({ ...db, streets: [...db.streets, street] }, street.id);
  return { streetId: street.id, joinCode, coordinatorPin };
}

export function addDemoHousehold(joinCode: string, raw: unknown): string {
  const input: AddHouseholdInput = parseAddHousehold(raw);
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) throw new InputError("That street link is not valid.");

  const existing = db.households.filter((household) => household.streetId === street.id);
  if (existing.length >= MAX_HOUSEHOLDS_PER_STREET) throw new InputError(STREET_FULL_MESSAGE);
  const center = street.isDemo ? DEMO_CENTER : getStreetCenter(street.id);
  const index = existing.length;
  const angle = index * 2.399963229728653;
  const radius = 0.00035 + 0.00017 * Math.sqrt(index);
  const lat = input.lat ?? center.lat + Math.sin(angle) * radius;
  const lng = input.lng ?? center.lng + Math.cos(angle) * radius * 1.45;

  const household = {
    id: makeId("home"),
    streetId: street.id,
    displayName: input.displayName,
    addressLabel: input.addressLabel || input.displayName,
    lat,
    lng,
    priority: false,
    notes: "",
    createdAt: new Date().toISOString(),
  };

  commit({ ...db, households: [...db.households, household] }, street.id);
  return household.id;
}

export function submitDemoCheckIn(joinCode: string, raw: unknown): void {
  const input: CheckInInput = parseCheckInInput(raw);
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) throw new InputError("That street link is not valid.");
  const household = db.households.find((h) => h.id === input.householdId && h.streetId === street.id);
  if (!household) throw new InputError("That home is no longer on this street. Choose your home again.");

  const checkIn = {
    id: makeId("checkin"),
    householdId: household.id,
    status: input.status,
    needs: input.needs,
    message: input.message,
    createdAt: new Date().toISOString(),
  };

  commit(
    {
      ...db,
      checkIns: [...db.checkIns.filter((item) => item.householdId !== household.id), checkIn],
    },
    street.id,
  );
}

export function startDemoAlert(joinCode: string, raw: unknown, pin?: string | null): void {
  const { kind } = parseAlertInput(raw);
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) throw new InputError("That street link is not valid.");
  requireDemoCoordinator(street, pin);

  const now = new Date().toISOString();
  const ended = db.alerts.map((alert) =>
    alert.streetId === street.id && alert.endedAt === null ? { ...alert, endedAt: now } : alert,
  );
  const alert: Alert = {
    id: makeId("alert"),
    streetId: street.id,
    kind,
    message: formatAlertTitle(kind, street.name),
    startedAt: now,
    endedAt: null,
  };

  commit({ ...db, alerts: [...ended, alert] }, street.id);
}

export function endDemoAlert(joinCode: string, pin?: string | null): void {
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) throw new InputError("That street link is not valid.");
  requireDemoCoordinator(street, pin);
  const now = new Date().toISOString();
  commit(
    {
      ...db,
      alerts: db.alerts.map((alert) =>
        alert.streetId === street.id && alert.endedAt === null ? { ...alert, endedAt: now } : alert,
      ),
    },
    street.id,
  );
}

export function setDemoPriority(joinCode: string, raw: unknown, pin?: string | null): void {
  const { householdId, priority } = parsePriorityInput(raw);
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) throw new InputError("That street link is not valid.");
  requireDemoCoordinator(street, pin);
  const household = db.households.find((h) => h.id === householdId && h.streetId === street.id);
  if (!household) throw new InputError("That home is no longer on this street.");

  commit(
    {
      ...db,
      households: db.households.map((h) => (h.id === householdId ? { ...h, priority } : h)),
    },
    street.id,
  );
}

/**
 * Assign or complete a visit.
 *
 * Volunteers call this without a PIN and can only take an open visit or
 * complete the visit they hold. The coordinator passes the PIN: that unlocks
 * reassignment (taking a visit from another volunteer) and completing on their
 * behalf. A clash throws a 409 ApiRequestError naming who holds the visit.
 */
export function saveDemoVisit(joinCode: string, raw: unknown, pin?: string | null): void {
  const input: VisitInput = parseVisitInput(raw);
  const db = loadDb();
  const street = findStreet(db, joinCode);
  if (!street) throw new InputError("That street link is not valid.");
  const household = db.households.find((h) => h.id === input.householdId && h.streetId === street.id);
  if (!household) throw new InputError("That home is no longer on this street.");

  // A supplied PIN must be right; an invalid one is an error, not a silent downgrade to volunteer.
  if (pin !== undefined && pin !== null && pin !== "") {
    requireDemoCoordinator(street, pin);
  }
  const assignedByCoordinator = isDemoCoordinator(street, pin);

  const existing = db.visits
    .filter((visit) => visit.householdId === household.id)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];

  // A visit completed before the resident's latest check-in belongs to an older
  // request and must not block a volunteer from taking the new one.
  const latestCheckIn = db.checkIns
    .filter((checkIn) => checkIn.householdId === household.id)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const activeExisting = isVisitStale(existing, latestCheckIn) ? null : existing;

  const conflict = getVisitConflict(
    { volunteerName: input.volunteerName, status: input.status, assignedByCoordinator },
    activeExisting,
  );
  if (conflict) {
    throw new ApiRequestError(formatVisitConflict(conflict, household.displayName), 409, {
      code: conflict.kind,
      heldBy: conflict.heldBy,
    });
  }

  const now = new Date().toISOString();
  const visit = {
    id: activeExisting?.id ?? makeId("visit"),
    householdId: household.id,
    volunteerName: input.volunteerName,
    status: input.status,
    note: input.note,
    updatedAt: now,
  };

  commit(
    {
      ...db,
      visits: [...db.visits.filter((item) => item.householdId !== household.id), visit],
    },
    street.id,
  );
}

export function resetDemoStreet(joinCode: string): void {
  if (normaliseJoinCode(joinCode) !== DEMO_JOIN_CODE) {
    throw new InputError("Only the demo street can be reset.");
  }
  const db = loadDb();
  const fresh = createDemoSeed();
  const demoId = "demo-street";
  const keepHouseholdIds = new Set(db.households.filter((h) => h.streetId !== demoId).map((h) => h.id));
  const demoHouseholdIds = new Set(fresh.households.map((h) => h.id));

  const next: DemoDatabase = {
    version: 1,
    streets: [...db.streets.filter((street) => street.id !== demoId), ...fresh.streets],
    households: [...db.households.filter((h) => h.streetId !== demoId), ...fresh.households],
    checkIns: [
      ...db.checkIns.filter((c) => keepHouseholdIds.has(c.householdId) || !demoHouseholdIds.has(c.householdId)),
      ...fresh.checkIns,
    ],
    alerts: [...db.alerts.filter((alert) => alert.streetId !== demoId), ...fresh.alerts],
    visits: [
      ...db.visits.filter((v) => keepHouseholdIds.has(v.householdId) || !demoHouseholdIds.has(v.householdId)),
      ...fresh.visits,
    ],
  };

  commit(next, demoId);
}
