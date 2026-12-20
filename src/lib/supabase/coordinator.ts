import { parseCoordinatorPinHeader, verifyHashedPin } from "@/lib/pin";
import type { ApiStreet } from "./street-lookup";

export type CoordinatorAuthCode = "pin_missing" | "pin_wrong" | "street_locked";

/** 401/403 with a clear, friendly message for coordinator-only API routes. */
export class CoordinatorAuthError extends Error {
  status: number;
  code: CoordinatorAuthCode;

  constructor(status: number, code: CoordinatorAuthCode, message: string) {
    super(message);
    this.name = "CoordinatorAuthError";
    this.status = status;
    this.code = code;
  }
}

export const PIN_HEADER = "x-coordinator-pin";

/**
 * Verify the coordinator PIN supplied on a request header against the street's
 * salted hash. Throws CoordinatorAuthError when it is missing, wrong, or when
 * the street has no PIN at all (streets created before PINs existed are locked
 * and cannot be used for coordinator changes).
 */
export async function requireCoordinatorAccess(request: Request, street: ApiStreet): Promise<void> {
  if (!street.coordinator_pin_hash) {
    throw new CoordinatorAuthError(
      403,
      "street_locked",
      "This street has no coordinator PIN, so coordinator changes are locked. Create a new street to get a PIN.",
    );
  }
  const pin = parseCoordinatorPinHeader(request.headers.get(PIN_HEADER));
  if (!pin) {
    throw new CoordinatorAuthError(401, "pin_missing", "Enter the 6-digit coordinator PIN to make this change.");
  }
  const valid = await verifyHashedPin(pin, street.coordinator_pin_hash);
  if (!valid) {
    throw new CoordinatorAuthError(401, "pin_wrong", "That coordinator PIN is not right. Check it and try again.");
  }
}

/** True when the request carries the street's valid coordinator PIN. Never throws. */
export async function hasCoordinatorAccess(request: Request, street: ApiStreet): Promise<boolean> {
  const pin = parseCoordinatorPinHeader(request.headers.get(PIN_HEADER));
  if (!pin || !street.coordinator_pin_hash) return false;
  try {
    return await verifyHashedPin(pin, street.coordinator_pin_hash);
  } catch (error) {
    console.error("PIN check failed", error);
    return false;
  }
}
