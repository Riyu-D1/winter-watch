import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ApiError, apiErrorResponse, readJsonBody } from "./api";
import { hashPin, makePin } from "./pin";
import { RATE_LIMITS, enforceRateLimit, resetRateLimits } from "./rate-limit";
import { CoordinatorAuthError, PIN_HEADER, hasCoordinatorAccess, requireCoordinatorAccess } from "./supabase/coordinator";

let pinHash = "";

beforeAll(async () => {
  pinHash = await hashPin("246810");
});

function fakeStreet(overrides: Partial<{ coordinator_pin_hash: string | null }> = {}) {
  return {
    id: "street-1",
    name: "Oak Road",
    join_code: "OA-ABCDE",
    area: "Leeds",
    is_demo: false,
    coordinator_pin_hash: pinHash as string | null,
    ...overrides,
  };
}

function requestWithPin(pin?: string): Request {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (pin !== undefined) headers[PIN_HEADER] = pin;
  return new Request("https://winter-watch.test/api/streets/OA-ABCDE/alerts", { method: "POST", headers });
}

async function authFailure(promise: Promise<void>): Promise<CoordinatorAuthError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof CoordinatorAuthError) return error;
    throw error;
  }
  throw new Error("Expected a CoordinatorAuthError.");
}

describe("coordinator PIN auth on API requests", () => {
  it("accepts the correct PIN sent on the x-coordinator-pin header", async () => {
    await expect(requireCoordinatorAccess(requestWithPin("246810"), fakeStreet())).resolves.toBeUndefined();
    expect(await hasCoordinatorAccess(requestWithPin("246810"), fakeStreet())).toBe(true);
  });

  it("refuses a missing or malformed PIN with 401 pin_missing", async () => {
    const missing = await authFailure(requireCoordinatorAccess(requestWithPin(), fakeStreet()));
    expect(missing.status).toBe(401);
    expect(missing.code).toBe("pin_missing");
    expect(missing.message).toMatch(/6-digit coordinator PIN/i);

    const short = await authFailure(requireCoordinatorAccess(requestWithPin("24681"), fakeStreet()));
    expect(short.code).toBe("pin_missing");
  });

  it("refuses the wrong PIN with 401 pin_wrong", async () => {
    const wrong = await authFailure(requireCoordinatorAccess(requestWithPin("135790"), fakeStreet()));
    expect(wrong.status).toBe(401);
    expect(wrong.code).toBe("pin_wrong");
    expect(wrong.message).toMatch(/not right/i);
    expect(await hasCoordinatorAccess(requestWithPin("135790"), fakeStreet())).toBe(false);
    // A pedestrian guess at the demo PIN does not unlock a real street.
    expect(await hasCoordinatorAccess(requestWithPin("123456"), fakeStreet())).toBe(false);
  });

  it("refuses every request on a street with no PIN on record with 403 street_locked", async () => {
    const locked = await authFailure(
      requireCoordinatorAccess(requestWithPin("246810"), fakeStreet({ coordinator_pin_hash: null })),
    );
    expect(locked.status).toBe(403);
    expect(locked.code).toBe("street_locked");
    expect(locked.message).toMatch(/no coordinator PIN/i);
    expect(await hasCoordinatorAccess(requestWithPin("246810"), fakeStreet({ coordinator_pin_hash: null }))).toBe(
      false,
    );
  });

  it("generates a fresh salt for every hash so equal PINs are stored differently", async () => {
    const other = await hashPin("246810");
    expect(other).not.toBe(pinHash);
    await expect(requireCoordinatorAccess(requestWithPin("246810"), fakeStreet({ coordinator_pin_hash: other }))).resolves.toBeUndefined();
  });

  it("never accepts an unhashed stored value", async () => {
    const plain = await authFailure(requireCoordinatorAccess(requestWithPin("123456"), fakeStreet({ coordinator_pin_hash: "123456" })));
    expect(plain.code).toBe("pin_wrong");
    expect(makePin()).toMatch(/^\d{6}$/);
  });
});

describe("API error responses", () => {
  it("turns a visit conflict into a 409 with code and heldBy", async () => {
    const response = apiErrorResponse(
      new ApiError(409, "Sam is already visiting Grace Lin.", { code: "taken", heldBy: "Sam" }),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Sam is already visiting Grace Lin.",
      code: "taken",
      heldBy: "Sam",
    });
  });

  it("turns coordinator auth errors into 401/403 responses with their code", async () => {
    const wrong = apiErrorResponse(new CoordinatorAuthError(401, "pin_wrong", "That coordinator PIN is not right."));
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: "That coordinator PIN is not right.", code: "pin_wrong" });

    const locked = apiErrorResponse(new CoordinatorAuthError(403, "street_locked", "Locked."));
    expect(locked.status).toBe(403);
  });

  it("returns a friendly message and JSON body for malformed request bodies", async () => {
    const badRequest = new Request("https://winter-watch.test/api/streets", {
      method: "POST",
      body: "not json",
      headers: { "Content-Type": "application/json" },
    });
    let caught: unknown;
    try {
      await readJsonBody(badRequest);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ApiError);
    const response = apiErrorResponse(caught);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/valid JSON/i);
  });
});

describe("rate-limited API responses", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("answers the request after the limit with a 429 and Retry-After header", async () => {
    const makeRequest = () =>
      new Request("https://winter-watch.test/api/streets/OA-ABCDE/alerts", {
        method: "POST",
        headers: { "x-forwarded-for": "198.51.100.70" },
      });

    for (let i = 0; i < RATE_LIMITS.coordinator; i += 1) {
      enforceRateLimit(makeRequest(), "coordinator", "OA-ABCDE");
    }

    let caught: unknown;
    try {
      enforceRateLimit(makeRequest(), "coordinator", "OA-ABCDE");
    } catch (error) {
      caught = error;
    }
    const response = apiErrorResponse(caught);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    const body = await response.json();
    expect(body.code).toBe("rate_limited");
    expect(body.error).toMatch(/too many requests/i);
  });
});
