import { beforeEach, describe, expect, it } from "vitest";
import { DEMO_JOIN_CODE, createDemoSeed } from "./demo-seed";
import {
  addDemoHousehold,
  createDemoStreet,
  endDemoAlert,
  getDemoSnapshot,
  resetDemoStreet,
  saveDemoVisit,
  setDemoPriority,
  startDemoAlert,
  submitDemoCheckIn,
} from "./demo-store";
import { countStatuses, getActiveAlert, getHouseholdState } from "./status";
import type { StreetSnapshot } from "./types";

function demoSnapshot(): StreetSnapshot {
  const snapshot = getDemoSnapshot(DEMO_JOIN_CODE);
  if (!snapshot) throw new Error("Demo street is missing from the store.");
  return snapshot;
}

function findHome(snapshot: StreetSnapshot, householdId: string) {
  const household = snapshot.households.find((item) => item.id === householdId);
  if (!household) throw new Error(`Household ${householdId} is missing from the snapshot.`);
  return household;
}

const STARTING_COUNTS = { safe: 4, needsHelp: 3, notCheckedIn: 5, total: 12 };

beforeEach(() => {
  resetDemoStreet(DEMO_JOIN_CODE);
});

describe("browser demo store", () => {
  it("seeds the demo street fresh after a reset", () => {
    const fresh = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    const snapshot = demoSnapshot();

    expect(snapshot.street.name).toBe("Elm Street (demo)");
    expect(snapshot.street.isDemo).toBe(true);
    expect(snapshot.households).toHaveLength(12);
    expect(countStatuses(snapshot.households)).toEqual(STARTING_COUNTS);
    expect(snapshot.activeAlert).toBeNull();

    const priorityUnchecked = snapshot.households.filter(
      (household) => household.priority && getHouseholdState(household) === "not_checked_in",
    );
    expect(priorityUnchecked).toHaveLength(2);
    expect(priorityUnchecked.map((household) => household.displayName).sort()).toEqual(
      ["Doreen Price", "Tom & Jean Ellis"],
    );
    expect(fresh.households).toHaveLength(12);
  });

  it("checks a resident in, counts it, and lets them change their answer", () => {
    submitDemoCheckIn(DEMO_JOIN_CODE, {
      householdId: "demo-h02",
      status: "needs_help",
      needs: ["medicine", "heating", "medicine"],
      message: "  Running low on tablets  ",
    });

    let snapshot = demoSnapshot();
    let bernard = findHome(snapshot, "demo-h02");
    expect(getHouseholdState(bernard)).toBe("needs_help");
    expect(bernard.checkIn?.needs).toEqual(["heating", "medicine"]);
    expect(bernard.checkIn?.message).toBe("Running low on tablets");
    expect(countStatuses(snapshot.households)).toEqual({ safe: 4, needsHelp: 4, notCheckedIn: 4, total: 12 });

    submitDemoCheckIn(DEMO_JOIN_CODE, {
      householdId: "demo-h02",
      status: "safe",
      needs: ["food"],
      message: "should be cleared",
    });

    snapshot = demoSnapshot();
    bernard = findHome(snapshot, "demo-h02");
    expect(bernard.checkIn?.status).toBe("safe");
    expect(bernard.checkIn?.needs).toEqual([]);
    expect(bernard.checkIn?.message).toBe("");
    expect(snapshot.households.filter((household) => household.id === "demo-h02")).toHaveLength(1);
    expect(countStatuses(snapshot.households)).toEqual({ safe: 5, needsHelp: 3, notCheckedIn: 4, total: 12 });
  });

  it("rejects incomplete or unknown check-ins without changing the street", () => {
    expect(() =>
      submitDemoCheckIn(DEMO_JOIN_CODE, { householdId: "demo-h02", status: "needs_help", needs: [], message: "" }),
    ).toThrow(/at least one kind of help/i);
    expect(() =>
      submitDemoCheckIn(DEMO_JOIN_CODE, {
        householdId: "demo-h02",
        status: "needs_help",
        needs: ["helicopter"],
        message: "",
      }),
    ).toThrow(/help you need/i);
    expect(() =>
      submitDemoCheckIn(DEMO_JOIN_CODE, { householdId: "demo-h02", status: "maybe", needs: [], message: "" }),
    ).toThrow(/I'm safe/i);
    expect(() =>
      submitDemoCheckIn(DEMO_JOIN_CODE, { householdId: "not-a-home", status: "safe", needs: [], message: "" }),
    ).toThrow(/no longer on this street/i);
    expect(() =>
      submitDemoCheckIn(DEMO_JOIN_CODE, {
        householdId: "demo-h02",
        status: "needs_help",
        needs: ["food"],
        message: "x".repeat(501),
      }),
    ).toThrow(/500 characters or fewer/i);

    expect(countStatuses(demoSnapshot().households)).toEqual(STARTING_COUNTS);
  });

  it("starts, replaces and ends alerts", () => {
    startDemoAlert(DEMO_JOIN_CODE, { kind: "power_cut" });
    let snapshot = demoSnapshot();
    expect(snapshot.activeAlert?.kind).toBe("power_cut");
    expect(snapshot.activeAlert?.message).toBe("Power cut alert for Elm Street (demo)");

    startDemoAlert(DEMO_JOIN_CODE, { kind: "snow" });
    snapshot = demoSnapshot();
    expect(snapshot.alerts).toHaveLength(2);
    expect(snapshot.alerts.filter((alert) => alert.endedAt === null)).toHaveLength(1);
    expect(getActiveAlert(snapshot.alerts)?.kind).toBe("snow");

    endDemoAlert(DEMO_JOIN_CODE);
    snapshot = demoSnapshot();
    expect(snapshot.activeAlert).toBeNull();
    expect(snapshot.alerts).toHaveLength(2);
    expect(() => startDemoAlert(DEMO_JOIN_CODE, { kind: "heatwave" })).toThrow(/cold snap, snow or power cut/i);
  });

  it("assigns a volunteer, marks the visit visited, and handles a later request", () => {
    saveDemoVisit(DEMO_JOIN_CODE, {
      householdId: "demo-h03",
      volunteerName: "  Alex  ",
      status: "assigned",
      note: "ignored while assigned",
    });
    let priya = findHome(demoSnapshot(), "demo-h03");
    expect(priya.visit?.status).toBe("assigned");
    expect(priya.visit?.volunteerName).toBe("Alex");
    expect(priya.visit?.note).toBe("");

    saveDemoVisit(DEMO_JOIN_CODE, {
      householdId: "demo-h03",
      volunteerName: "Alex",
      status: "visited",
      note: "Dropped off the prescription and a flask of soup.",
    });
    priya = findHome(demoSnapshot(), "demo-h03");
    expect(priya.visit?.status).toBe("visited");
    expect(priya.visit?.note).toBe("Dropped off the prescription and a flask of soup.");

    expect(() =>
      saveDemoVisit(DEMO_JOIN_CODE, {
        householdId: "demo-h03",
        volunteerName: "Sam",
        status: "assigned",
        note: "",
      }),
    ).toThrow(/already been marked as visited/i);

    // Asking for help again after a completed visit creates a new visit to make.
    submitDemoCheckIn(DEMO_JOIN_CODE, {
      householdId: "demo-h03",
      status: "needs_help",
      needs: ["food"],
      message: "Still stuck without a delivery.",
    });
    priya = findHome(demoSnapshot(), "demo-h03");
    expect(priya.visit).toBeNull();

    saveDemoVisit(DEMO_JOIN_CODE, {
      householdId: "demo-h03",
      volunteerName: "Sam",
      status: "assigned",
      note: "",
    });
    priya = findHome(demoSnapshot(), "demo-h03");
    expect(priya.visit?.status).toBe("assigned");
    expect(priya.visit?.volunteerName).toBe("Sam");
  });

  it("toggles priority and restores the demo with reset", () => {
    setDemoPriority(DEMO_JOIN_CODE, { householdId: "demo-h02", priority: true });
    expect(findHome(demoSnapshot(), "demo-h02").priority).toBe(true);
    setDemoPriority(DEMO_JOIN_CODE, { householdId: "demo-h02", priority: false });
    expect(findHome(demoSnapshot(), "demo-h02").priority).toBe(false);
    expect(() => setDemoPriority(DEMO_JOIN_CODE, { householdId: "missing", priority: true })).toThrow(
      /no longer on this street/i,
    );

    submitDemoCheckIn(DEMO_JOIN_CODE, {
      householdId: "demo-h01",
      status: "safe",
      needs: [],
      message: "",
    });
    startDemoAlert(DEMO_JOIN_CODE, { kind: "cold_snap" });
    saveDemoVisit(DEMO_JOIN_CODE, {
      householdId: "demo-h03",
      volunteerName: "Alex",
      status: "visited",
      note: "Checked in.",
    });
    resetDemoStreet(DEMO_JOIN_CODE);

    const reset = demoSnapshot();
    expect(reset.activeAlert).toBeNull();
    expect(reset.alerts).toHaveLength(0);
    expect(countStatuses(reset.households)).toEqual(STARTING_COUNTS);
    expect(findHome(reset, "demo-h03").visit).toBeNull();
  });

  it("creates a new street, adds a home and refuses to reset anything but the demo", () => {
    const created = createDemoStreet({ name: "Oak Road", area: "Leeds" });
    expect(created.joinCode).toMatch(/^LE-[A-Z2-9]{5}$/);
    expect(created.streetId).not.toBe("demo-street");

    expect(getDemoSnapshot(created.joinCode)?.households).toHaveLength(0);
    expect(getDemoSnapshot("NOT-A-REAL-CODE")).toBeNull();
    expect(() => resetDemoStreet(created.joinCode)).toThrow(/only the demo street/i);

    const householdId = addDemoHousehold(created.joinCode, { displayName: "28", addressLabel: "28 Oak Road" });
    const secondId = addDemoHousehold(created.joinCode, { displayName: "Flat 2" });
    let snapshot = getDemoSnapshot(created.joinCode);
    expect(snapshot?.households).toHaveLength(2);
    expect(findHome(snapshot as StreetSnapshot, householdId).addressLabel).toBe("28 Oak Road");
    // Without shared location, a home is placed near the middle of the street.
    expect(findHome(snapshot as StreetSnapshot, householdId).lat).toBeCloseTo(51.5364, 1);
    expect(findHome(snapshot as StreetSnapshot, secondId).addressLabel).toBe("Flat 2");

    submitDemoCheckIn(created.joinCode, {
      householdId,
      status: "needs_help",
      needs: ["heating"],
      message: "",
    });
    expect(countStatuses(demoSnapshot().households)).toEqual(STARTING_COUNTS);
    snapshot = getDemoSnapshot(created.joinCode);
    expect(findHome(snapshot as StreetSnapshot, householdId).checkIn?.needs).toEqual(["heating"]);

    // Adding a home to the demo street places it near the demo map centre too.
    const demoHomeId = addDemoHousehold(DEMO_JOIN_CODE, { displayName: "28 Elm Street" });
    const demoHome = findHome(demoSnapshot(), demoHomeId);
    expect(demoHome.lat).toBeCloseTo(51.5364, 1);
    expect(demoHome.lng).toBeCloseTo(-0.1033, 1);
    expect(demoSnapshot().households).toHaveLength(13);
  });
});
