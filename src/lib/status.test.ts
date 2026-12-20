import { describe, expect, it } from "vitest";
import { buildSnapshot, createDemoSeed } from "./demo-seed";
import {
  countStatuses,
  formatAlertTitle,
  formatVisitConflict,
  getActiveAlert,
  getHouseholdState,
  getVisitConflict,
  isSafeCheckInBeforeAlert,
  sortHouseholdsForCoordinator,
  sortHouseholdsForVolunteer,
} from "./status";
import type { CheckIn, Household, Visit } from "./types";

function makeCheckIn(householdId: string, status: "safe" | "needs_help", createdAt: string): CheckIn {
  return {
    id: `c-${householdId}`,
    householdId,
    status,
    needs: status === "needs_help" ? ["food"] : [],
    message: "",
    createdAt,
  };
}

function makeVisit(householdId: string, status: "assigned" | "visited", updatedAt: string, volunteerName = "Sam"): Visit {
  return { id: `v-${householdId}`, householdId, volunteerName, status, note: "", updatedAt };
}

function home(
  id: string,
  displayName: string,
  overrides: Partial<Omit<Household, "checkIn" | "visit">> & { checkIn?: CheckIn | null; visit?: Visit | null } = {},
): Household {
  return {
    id,
    streetId: "street-1",
    displayName,
    addressLabel: displayName,
    lat: 51.5,
    lng: -0.1,
    priority: false,
    notes: "",
    createdAt: "2026-12-18T09:00:00.000Z",
    checkIn: null,
    visit: null,
    ...overrides,
  };
}

describe("household status", () => {
  it("is safe when the latest check-in says safe", () => {
    expect(getHouseholdState({ checkIn: makeCheckIn("a", "safe", "2026-12-18T10:00:00Z") })).toBe("safe");
  });

  it("needs help when the latest check-in asks for help", () => {
    expect(getHouseholdState({ checkIn: makeCheckIn("a", "needs_help", "2026-12-18T10:00:00Z") })).toBe("needs_help");
  });

  it("is not checked in when there is no check-in", () => {
    expect(getHouseholdState({ checkIn: null })).toBe("not_checked_in");
  });

  it("does not treat a priority household without a check-in as safe", () => {
    expect(getHouseholdState({ checkIn: null, priority: true } as { checkIn: null; priority: boolean })).toBe(
      "not_checked_in",
    );
  });
});

describe("status counts", () => {
  it("counts the seeded demo street: 4 safe, 3 need help, 5 not checked in", () => {
    const demo = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    const checkIns = new Map(demo.checkIns.map((checkIn) => [checkIn.householdId, checkIn]));
    const households = demo.households.map((household) => ({
      ...household,
      checkIn: checkIns.get(household.id) ?? null,
      visit: null,
    }));

    expect(households).toHaveLength(12);
    expect(countStatuses(households)).toEqual({ safe: 4, needsHelp: 3, notCheckedIn: 5, total: 12 });
  });

  it("handles an empty street", () => {
    expect(countStatuses([])).toEqual({ safe: 0, needsHelp: 0, notCheckedIn: 0, total: 0 });
  });

  it("includes exactly two priority households that have not checked in on the demo street", () => {
    const demo = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    const checkedInIds = new Set(demo.checkIns.map((checkIn) => checkIn.householdId));
    const priorityUnchecked = demo.households.filter((household) => household.priority && !checkedInIds.has(household.id));
    expect(priorityUnchecked.map((household) => household.displayName).sort()).toEqual(["Doreen Price", "Tom & Jean Ellis"]);
  });
});

describe("coordinator sorting", () => {
  it("orders needs help, then priority unchecked, then other unchecked, then safe", () => {
    const households = [
      home("safe", "Aaron Safe", { checkIn: makeCheckIn("safe", "safe", "2026-12-18T10:00:00Z") }),
      home("unchecked", "Bella Unchecked"),
      home("priority-unchecked", "Cara Priority", { priority: true }),
      home("help", "Dan Help", { checkIn: makeCheckIn("help", "needs_help", "2026-12-18T10:05:00Z") }),
      home("safe-priority", "Eve Safe Priority", {
        priority: true,
        checkIn: makeCheckIn("safe-priority", "safe", "2026-12-18T10:03:00Z"),
      }),
      home("help-priority", "Finn Help Priority", {
        priority: true,
        checkIn: makeCheckIn("help-priority", "needs_help", "2026-12-18T10:01:00Z"),
      }),
    ];

    const order = sortHouseholdsForCoordinator(households).map((household) => household.id);
    expect(order.slice(0, 5)).toEqual(["help", "help-priority", "priority-unchecked", "unchecked", "safe-priority"]);
    expect(order[5]).toBe("safe");
  });

  it("puts the newest help request first within needs help", () => {
    const households = [
      home("older", "Older Help", { checkIn: makeCheckIn("older", "needs_help", "2026-12-18T10:00:00Z") }),
      home("newer", "Newer Help", { checkIn: makeCheckIn("newer", "needs_help", "2026-12-18T10:10:00Z") }),
    ];
    expect(sortHouseholdsForCoordinator(households).map((household) => household.id)).toEqual(["newer", "older"]);
  });

  it("does not mutate the input array", () => {
    const households = [home("b", "B"), home("a", "A")];
    const original = households.map((household) => household.id);
    sortHouseholdsForCoordinator(households);
    expect(households.map((household) => household.id)).toEqual(original);
  });
});

describe("volunteer sorting", () => {
  it("puts every priority household before non-priority ones and excludes safe homes without a visit", () => {
    const households = [
      home("safe", "Safe Home", { checkIn: makeCheckIn("safe", "safe", "2026-12-18T10:00:00Z") }),
      home("unchecked", "Unchecked Home"),
      home("priority-unchecked", "Priority Unchecked", { priority: true }),
      home("help", "Help Home", { checkIn: makeCheckIn("help", "needs_help", "2026-12-18T10:05:00Z") }),
      home("help-priority", "Help Priority", {
        priority: true,
        checkIn: makeCheckIn("help-priority", "needs_help", "2026-12-18T10:01:00Z"),
      }),
    ];

    const order = sortHouseholdsForVolunteer(households).map((household) => household.id);
    expect(order).toEqual(["help-priority", "priority-unchecked", "help", "unchecked"]);
  });

  it("puts open visits before assigned ones and completed visits last", () => {
    const households = [
      home("help-visited", "Visited Help", {
        checkIn: makeCheckIn("help-visited", "needs_help", "2026-12-18T10:20:00Z"),
        visit: makeVisit("help-visited", "visited", "2026-12-18T10:25:00Z"),
      }),
      home("help-assigned", "Assigned Help", {
        checkIn: makeCheckIn("help-assigned", "needs_help", "2026-12-18T10:15:00Z"),
        visit: makeVisit("help-assigned", "assigned", "2026-12-18T10:16:00Z"),
      }),
      home("help-open", "Open Help", { checkIn: makeCheckIn("help-open", "needs_help", "2026-12-18T10:05:00Z") }),
    ];

    expect(sortHouseholdsForVolunteer(households).map((household) => household.id)).toEqual([
      "help-open",
      "help-assigned",
      "help-visited",
    ]);
  });

  it("keeps a safe home in the queue when a coordinator assigned a visit", () => {
    const households = [
      home("safe", "Safe With Visit", {
        checkIn: makeCheckIn("safe", "safe", "2026-12-18T10:00:00Z"),
        visit: makeVisit("safe", "assigned", "2026-12-18T10:05:00Z"),
      }),
      home("help", "Help Home", { checkIn: makeCheckIn("help", "needs_help", "2026-12-18T10:05:00Z") }),
    ];
    expect(sortHouseholdsForVolunteer(households).map((household) => household.id)).toEqual(["help", "safe"]);
  });
});

describe("snapshot building", () => {
  it("keeps a visit that was completed after the resident's latest check-in", () => {
    const seed = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    const snapshot = buildSnapshot(seed.streets[0], seed.households, seed.checkIns, seed.alerts, seed.visits);
    const sofia = snapshot.households.find((household) => household.id === "demo-h06");

    expect(sofia?.checkIn?.status).toBe("needs_help");
    expect(sofia?.visit?.status).toBe("visited");
    expect(snapshot.activeAlert).toBeNull();
  });

  it("ignores a completed visit that predates a newer request for help", () => {
    const seed = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    seed.checkIns = seed.checkIns.filter((checkIn) => checkIn.householdId !== "demo-h06");
    seed.visits = seed.visits.filter((visit) => visit.householdId !== "demo-h06");
    seed.checkIns.push({
      id: "new-help",
      householdId: "demo-h06",
      status: "needs_help",
      needs: ["food"],
      message: "Asking again after the last visit.",
      createdAt: "2026-12-18T11:59:00.000Z",
    });
    seed.visits.push({
      id: "old-visit",
      householdId: "demo-h06",
      volunteerName: "Jo (demo volunteer)",
      status: "visited",
      note: "Done earlier.",
      updatedAt: "2026-12-18T11:56:00.000Z",
    });

    const snapshot = buildSnapshot(seed.streets[0], seed.households, seed.checkIns, seed.alerts, seed.visits);
    const sofia = snapshot.households.find((household) => household.id === "demo-h06");

    expect(sofia?.checkIn?.status).toBe("needs_help");
    expect(sofia?.visit).toBeNull();
  });

  it("treats a finished visit tied to the check-in time as belonging to the older request", () => {
    const seed = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    const tied = "2026-12-18T11:59:00.000Z";

    // Same millisecond: a finished visit is stale, a fresh assignment still counts.
    seed.visits = seed.visits.filter((visit) => visit.householdId !== "demo-h06" && visit.householdId !== "demo-h11");
    seed.checkIns = seed.checkIns.filter((checkIn) => checkIn.householdId !== "demo-h06");
    seed.checkIns.push({
      id: "tied-help",
      householdId: "demo-h06",
      status: "needs_help",
      needs: ["food"],
      message: "",
      createdAt: tied,
    });
    seed.visits.push({
      id: "tied-visited",
      householdId: "demo-h06",
      volunteerName: "Jo (demo volunteer)",
      status: "visited",
      note: "",
      updatedAt: tied,
    });

    seed.checkIns = seed.checkIns.filter((checkIn) => checkIn.householdId !== "demo-h09");
    seed.checkIns.push({
      id: "tied-unchecked-help",
      householdId: "demo-h09",
      status: "needs_help",
      needs: ["heating"],
      message: "",
      createdAt: tied,
    });
    seed.visits.push({
      id: "tied-assigned",
      householdId: "demo-h09",
      volunteerName: "Sam (demo volunteer)",
      status: "assigned",
      note: "",
      updatedAt: tied,
    });

    const snapshot = buildSnapshot(seed.streets[0], seed.households, seed.checkIns, seed.alerts, seed.visits);
    expect(snapshot.households.find((household) => household.id === "demo-h06")?.visit).toBeNull();
    expect(snapshot.households.find((household) => household.id === "demo-h09")?.visit?.status).toBe("assigned");
  });

  it("uses only the latest check-in when a household has changed its answer", () => {
    const seed = createDemoSeed(new Date("2026-12-18T12:00:00Z"));
    seed.checkIns.push({
      id: "later-safe",
      householdId: "demo-h03",
      status: "safe",
      needs: [],
      message: "",
      createdAt: "2026-12-18T11:58:00.000Z",
    });

    const snapshot = buildSnapshot(seed.streets[0], seed.households, seed.checkIns, seed.alerts, seed.visits);
    const priya = snapshot.households.find((household) => household.id === "demo-h03");

    expect(priya?.checkIn?.id).toBe("later-safe");
    expect(priya?.checkIn?.status).toBe("safe");
  });
});

describe("alerts", () => {
  const base = { streetId: "s", message: "m" } as const;

  it("returns null when no alert is open", () => {
    expect(
      getActiveAlert([
        { ...base, id: "1", kind: "snow" as const, startedAt: "2026-12-18T08:00:00Z", endedAt: "2026-12-18T09:00:00Z" },
      ]),
    ).toBeNull();
  });

  it("picks the most recently started open alert", () => {
    const active = getActiveAlert([
      { ...base, id: "old", kind: "cold_snap" as const, startedAt: "2026-12-18T08:00:00Z", endedAt: null },
      { ...base, id: "new", kind: "power_cut" as const, startedAt: "2026-12-18T10:00:00Z", endedAt: null },
      { ...base, id: "ended", kind: "snow" as const, startedAt: "2026-12-18T11:00:00Z", endedAt: "2026-12-18T11:30:00Z" },
    ]);
    expect(active?.id).toBe("new");
  });

  it("formats a readable alert title", () => {
    expect(formatAlertTitle("power_cut", "Elm Street (demo)")).toBe("Power cut alert for Elm Street (demo)");
    expect(formatAlertTitle("snow", "Oak Road")).toBe("Snow alert for Oak Road");
    expect(formatAlertTitle("cold_snap", "Oak Road")).toBe("Cold snap alert for Oak Road");
  });
});

describe("alert-scoped check-ins", () => {
  const alert = { startedAt: "2026-12-18T12:00:00Z" };

  it("treats a safe check-in from before the alert as not checked in during it", () => {
    const household = { checkIn: makeCheckIn("a", "safe", "2026-12-18T11:30:00Z") };
    expect(getHouseholdState(household)).toBe("safe");
    expect(getHouseholdState(household, alert)).toBe("not_checked_in");
    expect(getHouseholdState(household, null)).toBe("safe");
    expect(isSafeCheckInBeforeAlert(household, alert)).toBe(true);
  });

  it("counts a safe check-in made after the alert started, and one at the same moment", () => {
    expect(getHouseholdState({ checkIn: makeCheckIn("a", "safe", "2026-12-18T12:05:00Z") }, alert)).toBe("safe");
    expect(getHouseholdState({ checkIn: makeCheckIn("a", "safe", "2026-12-18T12:00:00Z") }, alert)).toBe("safe");
    expect(isSafeCheckInBeforeAlert({ checkIn: makeCheckIn("a", "safe", "2026-12-18T12:05:00Z") }, alert)).toBe(false);
  });

  it("keeps a help request visible whether it was made before or during the alert", () => {
    const before = { checkIn: makeCheckIn("a", "needs_help", "2026-12-18T11:30:00Z") };
    const during = { checkIn: makeCheckIn("a", "needs_help", "2026-12-18T12:30:00Z") };
    expect(getHouseholdState(before, alert)).toBe("needs_help");
    expect(getHouseholdState(during, alert)).toBe("needs_help");
  });

  it("recounts and re-sorts households using the active alert", () => {
    const households = [
      home("pre-safe", "Ada Before", { checkIn: makeCheckIn("pre-safe", "safe", "2026-12-18T11:00:00Z") }),
      home("new-safe", "Ben After", { checkIn: makeCheckIn("new-safe", "safe", "2026-12-18T12:10:00Z") }),
      home("help", "Cara Help", { checkIn: makeCheckIn("help", "needs_help", "2026-12-18T09:00:00Z") }),
      home("never", "Dan Never"),
    ];

    expect(countStatuses(households, alert)).toEqual({ safe: 1, needsHelp: 1, notCheckedIn: 2, total: 4 });
    // Pre-alert safe homes become unchecked, so they sort alphabetically with the other unchecked homes.
    expect(sortHouseholdsForCoordinator(households, alert).map((household) => household.id)).toEqual([
      "help",
      "pre-safe",
      "never",
      "new-safe",
    ]);
    // Without an alert the same street has two safe homes and the pre-alert one sorts to the end.
    expect(countStatuses(households).safe).toBe(2);
    expect(sortHouseholdsForCoordinator(households).slice(0, 2).map((household) => household.id)).toEqual([
      "help",
      "never",
    ]);
  });

  it("puts a household that was only safe before the alert back in the volunteer queue", () => {
    const households = [
      home("pre-safe", "Ada Before", {
        priority: true,
        checkIn: makeCheckIn("pre-safe", "safe", "2026-12-18T11:00:00Z"),
      }),
      home("new-safe", "Ben After", { checkIn: makeCheckIn("new-safe", "safe", "2026-12-18T12:10:00Z") }),
    ];
    expect(sortHouseholdsForVolunteer(households)).toEqual([]);
    expect(sortHouseholdsForVolunteer(households, alert).map((household) => household.id)).toEqual(["pre-safe"]);
  });
});

describe("visit conflicts", () => {
  const assignedToSam = { status: "assigned" as const, volunteerName: "Sam" };
  const visitedBySam = { status: "visited" as const, volunteerName: "Sam" };

  it("returns no conflict when nobody holds the visit", () => {
    expect(getVisitConflict({ volunteerName: "Alex", status: "assigned" }, null)).toBeNull();
  });

  it("blocks another volunteer from taking an assigned visit and says who has it", () => {
    const conflict = getVisitConflict({ volunteerName: "Alex", status: "assigned" }, assignedToSam);
    expect(conflict).toEqual({ kind: "taken", heldBy: "Sam", heldStatus: "assigned" });
    expect(formatVisitConflict(conflict!, "Grace Lin")).toBe(
      "Sam is already visiting Grace Lin. Ask the coordinator to reassign it if you can help.",
    );
  });

  it("lets the volunteer who holds the visit take or complete it", () => {
    expect(getVisitConflict({ volunteerName: "Sam", status: "assigned" }, assignedToSam)).toBeNull();
    expect(getVisitConflict({ volunteerName: "  sam ", status: "visited" }, assignedToSam)).toBeNull();
    expect(getVisitConflict({ volunteerName: "Sam", status: "visited" }, visitedBySam)).toBeNull();
  });

  it("blocks taking a visit that has already been marked visited", () => {
    const conflict = getVisitConflict({ volunteerName: "Alex", status: "assigned" }, visitedBySam);
    expect(conflict?.kind).toBe("already_visited");
    expect(formatVisitConflict(conflict!, "Grace Lin")).toMatch(/already been marked as visited/i);
  });

  it("does not let a different volunteer complete someone else's visit", () => {
    const conflict = getVisitConflict({ volunteerName: "Alex", status: "visited" }, assignedToSam);
    expect(conflict).toEqual({ kind: "taken", heldBy: "Sam", heldStatus: "assigned" });
  });

  it("lets a verified coordinator reassign or complete any visit", () => {
    expect(
      getVisitConflict({ volunteerName: "Alex", status: "assigned", assignedByCoordinator: true }, assignedToSam),
    ).toBeNull();
    expect(
      getVisitConflict({ volunteerName: "Coordinator", status: "visited", assignedByCoordinator: true }, visitedBySam),
    ).toBeNull();
    // The coordinator flag does not override the visited guard when taking a new volunteer.
    expect(
      getVisitConflict({ volunteerName: "Alex", status: "assigned", assignedByCoordinator: true }, visitedBySam)?.kind,
    ).toBe("already_visited");
  });
});
