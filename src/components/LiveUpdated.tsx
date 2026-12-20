"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { STALE_AFTER_MS } from "@/lib/useStreetData";

/** "14:05" for a timestamp in milliseconds, or an empty string when unknown. */
export function formatClock(ms: number | null): string {
  if (!ms) return "";
  return new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

interface LiveUpdatedProps {
  lastUpdatedAt: number | null;
  refreshing: boolean;
  onRefresh: () => void | Promise<void>;
}

/**
 * Shows when the data on screen was last refreshed, and warns clearly once the
 * page has gone stale (no successful update for STALE_AFTER_MS).
 */
export function LiveUpdated({ lastUpdatedAt, refreshing, onRefresh }: LiveUpdatedProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const stale = lastUpdatedAt !== null && now - lastUpdatedAt > STALE_AFTER_MS;

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-bold text-muted">
        <span className="inline-flex items-center gap-2">
          <span className="live-dot" aria-hidden="true" />
          {lastUpdatedAt ? `Updated ${formatClock(lastUpdatedAt)}` : "Updating…"}
        </span>
        <span className="font-semibold">Live updates on</span>
      </div>

      {stale ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[14px] border-2 border-amber bg-amber-soft px-4 py-3.5 text-sm font-bold text-ink sm:flex-row sm:items-center sm:justify-between"
        >
          <span>
            These figures may be out of date. This page last updated at {formatClock(lastUpdatedAt)} and hasn&apos;t
            refreshed since. Check your connection, then refresh.
          </span>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={refreshing}
            className="btn btn-secondary btn-sm shrink-0 self-start sm:self-auto"
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Refresh now
          </button>
        </div>
      ) : null}
    </div>
  );
}
