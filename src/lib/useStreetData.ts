"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchStreetSnapshot, getDataMode, subscribeStreetChanges } from "./adapter";
import { getErrorMessage } from "./client";
import type { DataMode, StreetSnapshot } from "./types";

export type StreetLoadStatus = "loading" | "ready" | "not_found" | "error";

export interface StreetDataState {
  mode: DataMode | null;
  snapshot: StreetSnapshot | null;
  status: StreetLoadStatus;
  error: string | null;
  /** An error from a background refresh, while the last good snapshot stays visible. */
  refreshError: string | null;
  refreshing: boolean;
}

/**
 * Loads a street, keeps it live (Realtime or BroadcastChannel), and refreshes
 * when the tab regains focus as a fallback if a live signal is missed.
 */
export function useStreetData(joinCode: string) {
  const [state, setState] = useState<StreetDataState>({
    mode: null,
    snapshot: null,
    status: "loading",
    error: null,
    refreshError: null,
    refreshing: false,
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
      const snapshot = await fetchStreetSnapshot(mode, joinCode);
      if (requestId !== requestRef.current) return;
      setState({
        mode,
        snapshot,
        status: snapshot ? "ready" : "not_found",
        error: null,
        refreshError: null,
        refreshing: false,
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
  }, [joinCode]);

  useEffect(() => {
    requestRef.current += 1;
    setState({
      mode: null,
      snapshot: null,
      status: "loading",
      error: null,
      refreshError: null,
      refreshing: false,
    });
    void refresh();
  }, [refresh]);

  const mode = state.mode;
  const streetId = state.snapshot?.street.id ?? null;

  useEffect(() => {
    if (!mode || !streetId) return;
    return subscribeStreetChanges(mode, streetId, () => {
      void refresh();
    });
  }, [mode, streetId, refresh]);

  useEffect(() => {
    if (!mode || !streetId) return;
    const onFocus = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [mode, streetId, refresh]);

  return { ...state, refresh };
}
