import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { RATE_LIMITS, clientIp, enforceRateLimit, peekRateLimit, resetRateLimits } from "./rate-limit";

function requestFrom(ip: string, headers: Record<string, string> = {}): Request {
  return new Request("https://winter-watch.test/api/streets/ELM-DEMO/check-ins", {
    method: "POST",
    headers: { "x-forwarded-for": ip, ...headers },
  });
}

function rateLimitError(action: () => void): ApiError {
  try {
    action();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("Expected a 429 ApiError.");
}

beforeEach(() => {
  resetRateLimits();
});

describe("rate limiting", () => {
  it("reads the client address from proxy headers", () => {
    expect(clientIp(requestFrom("203.0.113.9, 10.0.0.1"))).toBe("203.0.113.9");
    expect(clientIp(new Request("https://winter-watch.test", { headers: { "x-real-ip": "198.51.100.4" } }))).toBe(
      "198.51.100.4",
    );
    expect(clientIp(new Request("https://winter-watch.test"))).toBe("unknown");
  });

  it("allows requests up to the limit and then throws a friendly 429", () => {
    const ip = "203.0.113.10";
    for (let i = 0; i < RATE_LIMITS.coordinator; i += 1) {
      expect(() => enforceRateLimit(requestFrom(ip), "coordinator", "ELM-DEMO")).not.toThrow();
    }
    expect(peekRateLimit("coordinator", ip, "ELM-DEMO")).toBe(RATE_LIMITS.coordinator);

    const error = rateLimitError(() => enforceRateLimit(requestFrom(ip), "coordinator", "ELM-DEMO"));
    expect(error.status).toBe(429);
    expect(error.code).toBe("rate_limited");
    expect(error.retryAfterSeconds).toBeGreaterThan(0);
    expect(error.message).toMatch(/too many requests/i);
    expect(error.message).toMatch(/wait a few minutes/i);
  });

  it("keeps limits separate for each IP and join code", () => {
    const ip = "203.0.113.20";
    for (let i = 0; i < RATE_LIMITS.create; i += 1) {
      enforceRateLimit(requestFrom(ip), "create");
    }
    expect(rateLimitError(() => enforceRateLimit(requestFrom(ip), "create")).status).toBe(429);

    // Another address still has its full allowance.
    expect(() => enforceRateLimit(requestFrom("203.0.113.21"), "create")).not.toThrow();
    // A different bucket for the same address is unaffected.
    expect(() => enforceRateLimit(requestFrom(ip), "join", "ELM-DEMO")).not.toThrow();
    // Another street (join code) has its own join allowance.
    expect(peekRateLimit("join", ip, "ELM-DEMO")).toBe(1);
    expect(peekRateLimit("join", ip, "OAK-ABCDE")).toBe(0);
  });

  it("treats join codes as case-insensitive when counting", () => {
    const ip = "203.0.113.30";
    enforceRateLimit(requestFrom(ip), "join", "elm-demo");
    enforceRateLimit(requestFrom(ip), "join", "ELM-DEMO");
    expect(peekRateLimit("join", ip, "ELM-DEMO")).toBe(2);
  });
});
