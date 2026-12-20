import { ApiError } from "./api";

/**
 * Small in-memory rate limiter.
 *
 * Counters live in the memory of one server instance. On a single long-running
 * server (or a warm serverless instance) this stops accidental loops and PIN
 * guessing from one device. On serverless hosts each instance keeps its own
 * counters, so treat this as a first line of defence alongside the database
 * caps (one street, max 200 homes) rather than a global quota.
 */

export type RateBucket = "read" | "join" | "write" | "coordinator" | "create";

const WINDOW_MS = 10 * 60 * 1000;

/** Requests allowed per IP + join code (or IP alone for "create") in ten minutes. */
export const RATE_LIMITS: Record<RateBucket, number> = {
  read: 300,
  join: 90,
  write: 80,
  coordinator: 40,
  create: 10,
};

const BUCKET_LABELS: Record<RateBucket, string> = {
  read: "reading a street",
  join: "checking in",
  write: "updating a visit",
  coordinator: "coordinator actions",
  create: "creating streets",
};

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();
let lastSweep = 0;

function sweep(now: number) {
  if (now - lastSweep < WINDOW_MS) return;
  lastSweep = now;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
}

/** Best-effort client address from proxy headers. Falls back to "unknown". */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const candidates = ["x-real-ip", "cf-connecting-ip", "x-vercel-forwarded-for"];
  for (const header of candidates) {
    const value = request.headers.get(header)?.split(",")[0]?.trim();
    if (value) return value;
  }
  return "unknown";
}

function consume(key: string, bucket: RateBucket, now: number): { allowed: boolean; retryAfterSeconds: number } {
  sweep(now);
  const limit = RATE_LIMITS[bucket];
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Count one request against a bucket for this IP (and join code when given).
 * Throws a friendly 429 ApiError when the limit is reached.
 */
export function enforceRateLimit(request: Request, bucket: RateBucket, joinCode?: string): void {
  const ip = clientIp(request);
  const scope = joinCode ? `${bucket}:${ip}:${joinCode.trim().toUpperCase()}` : `${bucket}:${ip}`;
  const result = consume(scope, bucket, Date.now());
  if (!result.allowed) {
    throw new ApiError(
      429,
      `Too many requests for ${BUCKET_LABELS[bucket]} from this device. Please wait a few minutes and try again.`,
      { code: "rate_limited", retryAfterSeconds: result.retryAfterSeconds },
    );
  }
}

/** Test helper: forget all counters. */
export function resetRateLimits(): void {
  buckets.clear();
  lastSweep = 0;
}

/** Test helper: how many requests are currently counted for an IP + bucket. */
export function peekRateLimit(bucket: RateBucket, ip: string, joinCode?: string): number {
  const scope = joinCode ? `${bucket}:${ip}:${joinCode.trim().toUpperCase()}` : `${bucket}:${ip}`;
  return buckets.get(scope)?.count ?? 0;
}
