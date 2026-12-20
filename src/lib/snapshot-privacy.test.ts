import { describe, expect, it } from "vitest";
import { createDemoSeed, buildSnapshot } from "./demo-seed";
import { applySnapshotPrivacy, roundCoord } from "./snapshot-privacy";

function demoSnapshot() {
  const seed = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
  const snapshot = buildSnapshot(seed.streets[0], seed.households, seed.checkIns, seed.alerts, seed.visits);
  return { ...snapshot, locked: false, unlocked: true };
}

describe("snapshot privacy", () => {
  it("rounds coordinates to three decimal places", () => {
    expect(roundCoord(51.53678)).toBe(51.537);
    expect(roundCoord(-0.10398)).toBe(-0.104);
    expect(roundCoord(0)).toBe(0);
    expect(roundCoord(Number.NaN)).toBe(0);
  });

  it("removes coordinator notes and rounds coordinates for the public view", () => {
    const snapshot = demoSnapshot();
    const locked = applySnapshotPrivacy(snapshot, false);
    const ada = locked.households.find((household) => household.id === "demo-h01");

    expect(locked.unlocked).toBe(false);
    expect(ada?.notes).toBe("");
    expect(ada?.lat).toBe(51.537);
    expect(ada?.lng).toBe(-0.104);
    // Everything residents and volunteers need is still present.
    expect(ada?.displayName).toBe("Ada Whitfield");
    expect(ada?.checkIn?.status).toBe("safe");
    expect(ada?.visit).toBeNull();
    // The original snapshot is untouched.
    expect(snapshot.households.find((household) => household.id === "demo-h01")?.notes).toMatch(/Lives alone/);
  });

  it("returns the full snapshot unchanged for a valid coordinator", () => {
    const snapshot = demoSnapshot();
    const unlocked = applySnapshotPrivacy(snapshot, true);
    expect(unlocked).toBe(snapshot);
    expect(unlocked.households.find((household) => household.id === "demo-h01")?.notes).toMatch(/Lives alone/);
    expect(unlocked.households.find((household) => household.id === "demo-h01")?.lat).toBe(51.53678);
  });
});
