"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchStreetSnapshot, getDataMode, subscribeStreetChanges } from "./adapter";
import { getErrorMessage } from "./client";
import type { DataMode, StreetSnapshot } from "./types";

export type StreetLoadStatus = "loading" | "ready" | "not_found" | "error";

/** How long a snapshot may go without a successful refresh before the page warns that it is stale. */
export const STALE_AFTER_MS = 5 * 60 * 1000;

export interface StreetDataState {
  mode: DataMode | null;
  snapshot: StreetSnapshot | null;
  status: StreetLoadStatus;
  error: string | null;
  /** An error from a background refresh, while the last good snapshot stays visible. */
  refreshError: string | null;
  refreshing: boolean;
  /** When the snapshot in view was last fetched successfully. */
  lastUpdatedAt: number | null;
}

interface StreetDataOptions {
  /** Coordinator PIN for a coordinator page. Changing it reloads the snapshot as that viewer. */
  pin?: string | null;
  /** Set to false to hold off loading (for example while a saved PIN is read from storage). */
  enabled?: boolean;
}

/**
 * Loads a street, keeps it live (Realtime or BroadcastChannel), and refreshes
 * when the tab regains focus as a fallback if a live signal is missed.
 */
export function useStreetData(joinCode: string, options: StreetDataOptions = {}) {
  const { pin = null, enabled = true } = options;
  const [state, setState] = useState<StreetDataState>({
    mode: null,
    snapshot: null,
    status: "loading",
    error: null,
    refreshError: null,
    refreshing: false,
    lastUpdatedAt: null,
  });
  const requestRef = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++requestRef.current;
    setState((previous) => ({
      ...previous,
      status: previous.snapshot ? "ready" : "loading",
      error: null,
      refreshing: Boolean(previous.snapshot),
    }));

    try {
      const mode = await getDataMode();
      const snapshot = await fetchStreetSnapshot(mode, joinCode, pin);
      if (requestId !== requestRef.current) return;
      setState({
        mode,
        snapshot,
        status: snapshot ? "ready" : "not_found",
        error: null,
        refreshError: null,
        refreshing: false,
        lastUpdatedAt: Date.now(),
      });
    } catch (error) {
      if (requestId !== requestRef.current) return;
      const message = getErrorMessage(error, "We couldn't load this street. Please try again.");
      setState((previous) => ({
        ...previous,
        status: previous.snapshot ? "ready" : "error",
        error: previous.snapshot ? null : message,
        refreshError: previous.snapshot ? message : null,
        refreshing: false,
      }));
    }
  }, [joinCode, pin]);

  useEffect(() => {
    requestRef.current += 1;
    setState({
      mode: null,
      snapshot: null,
      status: "loading",
      error: null,
      refreshError: null,
      refreshing: false,
      lastUpdatedAt: null,
    });
    if (enabled) void refresh();
  }, [refresh, enabled]);

  const mode = state.mode;
  const streetId = state.snapshot?.street.id ?? null;

  useEffect(() => {
    if (!enabled || !mode || !streetId) return;
    return subscribeStreetChanges(mode, streetId, () => {
      void refresh();
    });
  }, [enabled, mode, streetId, refresh]);

  useEffect(() => {
    if (!enabled || !mode || !streetId) return;
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [enabled, mode, streetId, refresh]);

  return { ...state, refresh };
}
