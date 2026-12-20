import { beforeEach, describe, expect, it } from "vitest";
import { ApiRequestError } from "./client";
import { DEMO_JOIN_CODE, DEMO_PIN, createDemoSeed } from "./demo-seed";
import { MAX_HOUSEHOLDS_PER_STREET } from "./limits";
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
    startDemoAlert(DEMO_JOIN_CODE, { kind: "power_cut" }, DEMO_PIN);
    let snapshot = demoSnapshot();
    expect(snapshot.activeAlert?.kind).toBe("power_cut");
    expect(snapshot.activeAlert?.message).toBe("Power cut alert for Elm Street (demo)");

    startDemoAlert(DEMO_JOIN_CODE, { kind: "snow" }, DEMO_PIN);
    snapshot = demoSnapshot();
    expect(snapshot.alerts).toHaveLength(2);
    expect(snapshot.alerts.filter((alert) => alert.endedAt === null)).toHaveLength(1);
    expect(getActiveAlert(snapshot.alerts)?.kind).toBe("snow");

    endDemoAlert(DEMO_JOIN_CODE, DEMO_PIN);
    snapshot = demoSnapshot();
    expect(snapshot.activeAlert).toBeNull();
    expect(snapshot.alerts).toHaveLength(2);
    expect(() => startDemoAlert(DEMO_JOIN_CODE, { kind: "heatwave" }, DEMO_PIN)).toThrow(/cold snap, snow or power cut/i);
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
    setDemoPriority(DEMO_JOIN_CODE, { householdId: "demo-h02", priority: true }, DEMO_PIN);
    expect(findHome(demoSnapshot(), "demo-h02").priority).toBe(true);
    setDemoPriority(DEMO_JOIN_CODE, { householdId: "demo-h02", priority: false }, DEMO_PIN);
    expect(findHome(demoSnapshot(), "demo-h02").priority).toBe(false);
    expect(() => setDemoPriority(DEMO_JOIN_CODE, { householdId: "missing", priority: true }, DEMO_PIN)).toThrow(
      /no longer on this street/i,
    );

    submitDemoCheckIn(DEMO_JOIN_CODE, {
      householdId: "demo-h01",
      status: "safe",
      needs: [],
      message: "",
    });
    startDemoAlert(DEMO_JOIN_CODE, { kind: "cold_snap" }, DEMO_PIN);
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

function captureError(action: () => void): ApiRequestError {
  try {
    action();
  } catch (error) {
    if (error instanceof ApiRequestError) return error;
    throw error;
  }
  throw new Error("Expected an ApiRequestError, but the action succeeded.");
}

describe("demo coordinator PIN", () => {
  it("accepts the labelled demo PIN and refuses missing or wrong PINs with clear codes", () => {
    expect(() => startDemoAlert(DEMO_JOIN_CODE, { kind: "snow" })).toThrow(/coordinator PIN/i);
    const missing = captureError(() => startDemoAlert(DEMO_JOIN_CODE, { kind: "snow" }));
    expect(missing.status).toBe(401);
    expect(missing.code).toBe("pin_missing");

    const wrong = captureError(() => startDemoAlert(DEMO_JOIN_CODE, { kind: "snow" }, "000000"));
    expect(wrong.status).toBe(401);
    expect(wrong.code).toBe("pin_wrong");
    expect(demoSnapshot().activeAlert).toBeNull();

    expect(() => setDemoPriority(DEMO_JOIN_CODE, { householdId: "demo-h02", priority: true }, "12345")).toThrow(
      /coordinator PIN/i,
    );
    expect(() => endDemoAlert(DEMO_JOIN_CODE, "654321")).toThrow(/not right/i);
    expect(findHome(demoSnapshot(), "demo-h02").priority).toBe(false);

    expect(() => startDemoAlert(DEMO_JOIN_CODE, { kind: "cold_snap" }, DEMO_PIN)).not.toThrow();
    expect(demoSnapshot().activeAlert?.kind).toBe("cold_snap");
    expect(() => endDemoAlert(DEMO_JOIN_CODE, DEMO_PIN)).not.toThrow();
    expect(demoSnapshot().activeAlert).toBeNull();
  });

  it("gives a new street its own six-digit PIN and only unlocks that street with it", () => {
    const created = createDemoStreet({ name: "Oak Road", area: "Leeds" });
    expect(created.coordinatorPin).toMatch(/^\d{6}$/);
    expect(created.coordinatorPin).not.toBe(DEMO_PIN);

    expect(getDemoSnapshot(created.joinCode)?.unlocked).toBe(false);
    expect(getDemoSnapshot(created.joinCode, DEMO_PIN)?.unlocked).toBe(false);
    expect(getDemoSnapshot(created.joinCode, created.coordinatorPin)?.unlocked).toBe(true);

    const blocked = captureError(() => startDemoAlert(created.joinCode, { kind: "snow" }, DEMO_PIN));
    expect(blocked.status).toBe(401);
    expect(() => startDemoAlert(created.joinCode, { kind: "snow" }, created.coordinatorPin)).not.toThrow();
    expect(getDemoSnapshot(created.joinCode)?.activeAlert?.kind).toBe("snow");
  });

});

describe("demo snapshot privacy", () => {
  it("omits coordinator notes and rounds coordinates unless the PIN is valid", () => {
    const publicView = demoSnapshot();
    const ada = findHome(publicView, "demo-h01");
    expect(ada.notes).toBe("");
    expect(ada.lat).toBe(51.537);
    expect(ada.lng).toBe(-0.104);
    expect(ada.checkIn?.status).toBe("safe");
    expect(publicView.unlocked).toBe(false);

    const unlocked = getDemoSnapshot(DEMO_JOIN_CODE, DEMO_PIN);
    const adaPrivate = findHome(unlocked as StreetSnapshot, "demo-h01");
    expect(adaPrivate.notes).toMatch(/Lives alone/);
    expect(adaPrivate.lat).toBe(51.53678);
    expect((unlocked as StreetSnapshot).unlocked).toBe(true);
  });
});

describe("demo alert-scoped check-ins", () => {
  it("does not count a safe check-in from before the alert, but keeps help requests", () => {
    // Fresh demo: h01 (Ada) and h05 (Marcus) are safe; h03 (Priya) needs help.
    startDemoAlert(DEMO_JOIN_CODE, { kind: "power_cut" }, DEMO_PIN);
    const snapshot = demoSnapshot();
    const alert = snapshot.activeAlert;
    expect(alert).not.toBeNull();

    expect(getHouseholdState(findHome(snapshot, "demo-h01"), alert)).toBe("not_checked_in");
    expect(getHouseholdState(findHome(snapshot, "demo-h03"), alert)).toBe("needs_help");
    expect(countStatuses(snapshot.households, alert)).toEqual({ safe: 0, needsHelp: 3, notCheckedIn: 9, total: 12 });

    // A neighbour checking in safe during the alert is safe for this alert.
    submitDemoCheckIn(DEMO_JOIN_CODE, { householdId: "demo-h01", status: "safe", needs: [], message: "" });
    const after = demoSnapshot();
    expect(getHouseholdState(findHome(after, "demo-h01"), after.activeAlert)).toBe("safe");
    expect(countStatuses(after.households, after.activeAlert)).toEqual({ safe: 1, needsHelp: 3, notCheckedIn: 8, total: 12 });

    // Ending the alert returns to plain latest-check-in counts (4 safe, 3 help, 5 unchecked).
    endDemoAlert(DEMO_JOIN_CODE, DEMO_PIN);
    const ended = demoSnapshot();
    expect(countStatuses(ended.households)).toEqual(STARTING_COUNTS);
  });
});

describe("demo visit conflicts", () => {
  it("refuses taking a visit that belongs to another volunteer and names who has it", () => {
    // Demo seed: Grace Lin (demo-h11) has an assigned visit from Sam.
    const conflict = captureError(() =>
      saveDemoVisit(DEMO_JOIN_CODE, {
        householdId: "demo-h11",
        volunteerName: "Alex",
        status: "assigned",
        note: "",
      }),
    );
    expect(conflict.status).toBe(409);
    expect(conflict.code).toBe("taken");
    expect(conflict.heldBy).toBe("Sam (demo volunteer)");
    expect(conflict.message).toContain("Sam (demo volunteer)");
    expect(findHome(demoSnapshot(), "demo-h11").visit?.volunteerName).toBe("Sam (demo volunteer)");

    // The same volunteer can still complete their own visit.
    expect(() =>
      saveDemoVisit(DEMO_JOIN_CODE, {
        householdId: "demo-h11",
        volunteerName: "Sam (demo volunteer)",
        status: "visited",
        note: "Lift sorted.",
      }),
    ).not.toThrow();
    expect(findHome(demoSnapshot(), "demo-h11").visit?.status).toBe("visited");
  });

  it("lets only the coordinator reassign a taken visit, with a valid PIN", () => {
    const wrong = captureError(() =>
      saveDemoVisit(
        DEMO_JOIN_CODE,
        { householdId: "demo-h11", volunteerName: "Alex", status: "assigned", note: "" },
        "111111",
      ),
    );
    expect(wrong.status).toBe(401);

    expect(() =>
      saveDemoVisit(
        DEMO_JOIN_CODE,
        { householdId: "demo-h11", volunteerName: "Alex", status: "assigned", note: "" },
        DEMO_PIN,
      ),
    ).not.toThrow();
    const grace = findHome(demoSnapshot(), "demo-h11");
    expect(grace.visit?.status).toBe("assigned");
    expect(grace.visit?.volunteerName).toBe("Alex");
  });
});

describe("demo household cap", () => {
  it("stops a street at 200 households with a friendly message", () => {
    const created = createDemoStreet({ name: "Long Road", area: "York" });
    for (let i = 0; i < MAX_HOUSEHOLDS_PER_STREET; i += 1) {
      addDemoHousehold(created.joinCode, { displayName: `Home ${i + 1}` });
    }
    expect(getDemoSnapshot(created.joinCode)?.households).toHaveLength(MAX_HOUSEHOLDS_PER_STREET);
    expect(() => addDemoHousehold(created.joinCode, { displayName: "One too many" })).toThrow(/200 households/i);
    expect(getDemoSnapshot(created.joinCode)?.households).toHaveLength(MAX_HOUSEHOLDS_PER_STREET);
  });
});
