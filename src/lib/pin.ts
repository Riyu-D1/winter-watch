/**
 * Coordinator PIN helpers. Shared between route handlers and the browser demo.
 *
 * The PIN is six digits. It is never stored in plain text in shared mode:
 * only a random salt and a PBKDF2-SHA-256 hash are kept. Browsers without
 * Web Crypto in an insecure context fall back to the demo store's plain value.
 */

export const PIN_LENGTH = 6;
export const PIN_PATTERN = /^\d{6}$/;
export const PIN_ITERATIONS = 100_000;

function subtleCrypto(): SubtleCrypto | null {
  return globalThis.crypto?.subtle ?? null;
}

export function isPinFormat(value: unknown): value is string {
  return typeof value === "string" && PIN_PATTERN.test(value);
}

/** Parse the coordinator PIN header. Returns null when missing or not six digits. */
export function parseCoordinatorPinHeader(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return PIN_PATTERN.test(trimmed) ? trimmed : null;
}

export function makeSalt(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

/** Generate a random six-digit PIN using cryptographically strong randomness when available. */
export function makePin(): string {
  const range = 1_000_000;
  let value: number;
  if (globalThis.crypto?.getRandomValues) {
    const buffer = new Uint32Array(1);
    // Rejection sampling keeps every PIN equally likely.
    const limit = Math.floor(0xffffffff / range) * range;
    do {
      globalThis.crypto.getRandomValues(buffer);
      value = buffer[0];
    } while (value >= limit);
    value %= range;
  } else {
    value = Math.floor(Math.random() * range);
  }
  return value.toString().padStart(PIN_LENGTH, "0");
}

function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

/** Hash a PIN with PBKDF2-SHA-256. Returns "salt:hash" so one column holds both. */
export async function hashPin(pin: string, salt: string = makeSalt()): Promise<string> {
  const subtle = subtleCrypto();
  if (!subtle) throw new Error("Secure PIN hashing is not available in this environment.");
  const key = await subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: PIN_ITERATIONS },
    key,
    256,
  );
  return `pbkdf2$${PIN_ITERATIONS}$${salt}$${toHex(new Uint8Array(bits))}`;
}

/** Constant-time-ish string comparison to avoid leaking how many characters matched. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Check a PIN against a stored "pbkdf2$iterations$salt$hash" value. */
export async function verifyHashedPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || !isPinFormat(pin)) return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  const salt = parts[2];
  const expected = parts[3];
  if (!Number.isFinite(iterations) || iterations < 1 || !salt || !expected) return false;
  const subtle = subtleCrypto();
  if (!subtle) return false;
  const key = await subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations },
    key,
    256,
  );
  return safeEqual(toHex(new Uint8Array(bits)), expected);
}
