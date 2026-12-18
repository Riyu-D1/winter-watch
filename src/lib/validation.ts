import {
  ALERT_KINDS,
  CHECK_IN_STATUSES,
  NEEDS,
  type AddHouseholdInput,
  type AlertKind,
  type CheckInInput,
  type CheckInStatus,
  type CreateStreetInput,
  type Need,
  type VisitInput,
  type VisitStatus,
} from "./types";

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  throw new InputError("Send a valid request and try again.");
}

function text(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== "string") throw new InputError(`${label} is required.`);
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (trimmed.length < min) throw new InputError(`${label} is required.`);
  if (trimmed.length > max) throw new InputError(`${label} must be ${max} characters or fewer.`);
  return trimmed;
}

function optionalText(value: unknown, label: string, max: number): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new InputError(`${label} must be text.`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new InputError(`${label} must be ${max} characters or fewer.`);
  return trimmed;
}

export function normaliseJoinCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

export function isValidJoinCode(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{2,23}$/.test(code);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function makeJoinCode(area: string): string {
  const prefix =
    area
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 2) || "WW";
  const bytes = new Uint8Array(5);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let suffix = "";
  for (const byte of bytes) suffix += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return `${prefix}-${suffix}`;
}

export function makeId(prefix: string): string {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${globalThis.crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseCreateStreet(body: unknown): CreateStreetInput {
  const record = asRecord(body);
  return {
    name: text(record.name, "Street name", 2, 60),
    area: text(record.area, "Area", 2, 60),
  };
}

export function parseAddHousehold(body: unknown): AddHouseholdInput {
  const record = asRecord(body);
  const displayName = text(record.displayName, "Home name", 1, 60);
  const addressLabel = optionalText(record.addressLabel, "Address label", 80);
  let lat: number | undefined;
  let lng: number | undefined;

  const hasLat = record.lat !== undefined && record.lat !== null && record.lat !== "";
  const hasLng = record.lng !== undefined && record.lng !== null && record.lng !== "";
  if (hasLat !== hasLng) throw new InputError("Add both a latitude and longitude, or neither.");

  if (hasLat && hasLng) {
    lat = typeof record.lat === "number" ? record.lat : Number(record.lat);
    lng = typeof record.lng === "number" ? record.lng : Number(record.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new InputError("Location coordinates are not valid.");
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) throw new InputError("Location coordinates are not valid.");
  }

  return { displayName, addressLabel, lat, lng };
}

export function parseCheckInInput(body: unknown): CheckInInput {
  const record = asRecord(body);
  const householdId = text(record.householdId, "Home", 1, 100);
  if (typeof record.status !== "string" || !CHECK_IN_STATUSES.includes(record.status as CheckInStatus)) {
    throw new InputError("Choose 'I'm safe' or 'I need help'.");
  }
  const status = record.status as CheckInStatus;

  if (status === "safe") {
    return { householdId, status, needs: [], message: "" };
  }

  const rawNeeds = record.needs ?? [];
  if (!Array.isArray(rawNeeds)) throw new InputError("Choose the help you need from the list.");
  const unknownNeed = rawNeeds.find((item) => typeof item !== "string" || !NEEDS.includes(item as Need));
  if (unknownNeed !== undefined) throw new InputError("Choose the help you need from the list.");
  const selected = new Set(rawNeeds as Need[]);
  const needs = NEEDS.filter((need) => selected.has(need));
  if (needs.length === 0) throw new InputError("Tick at least one kind of help, or choose 'I'm safe'.");

  const message = optionalText(record.message, "Message", 500);
  return { householdId, status, needs, message };
}

export function parseAlertInput(body: unknown): { kind: AlertKind } {
  const record = asRecord(body);
  if (typeof record.kind !== "string" || !ALERT_KINDS.includes(record.kind as AlertKind)) {
    throw new InputError("Choose cold snap, snow or power cut.");
  }
  return { kind: record.kind as AlertKind };
}

export function parseVisitInput(body: unknown): VisitInput {
  const record = asRecord(body);
  const householdId = text(record.householdId, "Home", 1, 100);
  const volunteerName = text(record.volunteerName, "Your name", 1, 60);
  if (typeof record.status !== "string" || !["assigned", "visited"].includes(record.status)) {
    throw new InputError("Choose whether you are taking or completing the visit.");
  }
  const status = record.status as VisitStatus;
  const note = status === "visited" ? optionalText(record.note, "Visit note", 300) : "";
  return { householdId, volunteerName, status, note };
}

export function parsePriorityInput(body: unknown): { householdId: string; priority: boolean } {
  const record = asRecord(body);
  const householdId = text(record.householdId, "Home", 1, 100);
  if (typeof record.priority !== "boolean") throw new InputError("Priority must be true or false.");
  return { householdId, priority: record.priority };
}

export function parseHouseholdId(body: unknown): string {
  const record = asRecord(body);
  return text(record.householdId, "Home", 1, 100);
}
