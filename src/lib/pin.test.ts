import { describe, expect, it } from "vitest";
import {
  PIN_ITERATIONS,
  hashPin,
  isPinFormat,
  makePin,
  makeSalt,
  parseCoordinatorPinHeader,
  safeEqual,
  verifyHashedPin,
} from "./pin";

describe("coordinator PIN helpers", () => {
  it("generates six-digit PINs", () => {
    for (let i = 0; i < 25; i += 1) {
      const pin = makePin();
      expect(pin).toMatch(/^\d{6}$/);
      expect(isPinFormat(pin)).toBe(true);
    }
  });

  it("only accepts exactly six digits", () => {
    expect(isPinFormat("123456")).toBe(true);
    expect(isPinFormat("012345")).toBe(true);
    expect(isPinFormat("12345")).toBe(false);
    expect(isPinFormat("1234567")).toBe(false);
    expect(isPinFormat("12345a")).toBe(false);
    expect(isPinFormat(" 123456")).toBe(false);
    expect(isPinFormat(123456)).toBe(false);
    expect(isPinFormat(null)).toBe(false);
  });

  it("parses and trims the PIN header", () => {
    expect(parseCoordinatorPinHeader(" 123456 ")).toBe("123456");
    expect(parseCoordinatorPinHeader("12345")).toBeNull();
    expect(parseCoordinatorPinHeader("abcdef")).toBeNull();
    expect(parseCoordinatorPinHeader(null)).toBeNull();
    expect(parseCoordinatorPinHeader(undefined)).toBeNull();
  });

  it("hashes a PIN with a random salt and verifies it", async () => {
    const pin = "482913";
    const first = await hashPin(pin);
    const second = await hashPin(pin);

    expect(first).toMatch(new RegExp(`^pbkdf2\\$${PIN_ITERATIONS}\\$[0-9a-f]{32}\\$[0-9a-f]{64}$`));
    expect(first).not.toContain(pin);
    // A fresh salt means the same PIN never produces the same stored value twice.
    expect(first).not.toBe(second);

    expect(await verifyHashedPin(pin, first)).toBe(true);
    expect(await verifyHashedPin(pin, second)).toBe(true);
    expect(await verifyHashedPin("482914", first)).toBe(false);
    expect(await verifyHashedPin("000000", second)).toBe(false);
  });

  it("rejects malformed or missing stored hashes", async () => {
    expect(await verifyHashedPin("123456", null)).toBe(false);
    expect(await verifyHashedPin("123456", "")).toBe(false);
    expect(await verifyHashedPin("123456", "123456")).toBe(false);
    expect(await verifyHashedPin("123456", "pbkdf2$100000$salt")).toBe(false);
    expect(await verifyHashedPin("123456", "sha1$1$salt$hash")).toBe(false);
    expect(await verifyHashedPin("12345", await hashPin("12345"))).toBe(false);
  });

  it("compares strings without leaking a prefix match", () => {
    expect(safeEqual("123456", "123456")).toBe(true);
    expect(safeEqual("123456", "123457")).toBe(false);
    expect(safeEqual("123456", "12345")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });

  it("makes hex salts of 32 characters", () => {
    const salt = makeSalt();
    expect(salt).toMatch(/^[0-9a-f]{32}$/);
    expect(salt).not.toBe(makeSalt());
  });
});
