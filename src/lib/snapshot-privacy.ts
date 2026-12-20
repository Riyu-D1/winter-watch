import type { StreetSnapshot } from "./types";

/** Coordinates are rounded to roughly 110 m so the public snapshot does not reveal a front door. */
export function roundCoord(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

/**
 * Public snapshots carry what residents and volunteers need and nothing more:
 * coordinator notes are removed and home coordinates are rounded to three
 * decimal places. A snapshot fetched with a valid coordinator PIN (unlocked)
 * is returned unchanged.
 *
 * The input snapshot is never mutated.
 */
export function applySnapshotPrivacy(snapshot: StreetSnapshot, unlocked: boolean): StreetSnapshot {
  if (unlocked) return snapshot;
  return {
    ...snapshot,
    unlocked: false,
    households: snapshot.households.map((household) => ({
      ...household,
      notes: "",
      lat: roundCoord(household.lat),
      lng: roundCoord(household.lng),
    })),
  };
}
