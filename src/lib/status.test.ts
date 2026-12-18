import { describe, expect, it } from "vitest";
import { buildSnapshot, createDemoSeed } from "./demo-seed";
import {
  countStatuses,
  formatAlertTitle,
  getActiveAlert,
  getHouseholdState,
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
