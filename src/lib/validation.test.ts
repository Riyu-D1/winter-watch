import { describe, expect, it } from "vitest";
import { ApiRequestError } from "./client";
import { apiResponseError } from "./adapter";
import {
  InputError,
  isValidJoinCode,
  makeJoinCode,
  normaliseJoinCode,
  parseAddHousehold,
  parseAlertInput,
  parseCheckInInput,
  parseCreateStreet,
  parseHouseholdId,
  parsePriorityInput,
  parseVisitInput,
} from "./validation";

describe("validation", () => {
  it("cleans up join codes and makes readable new ones", () => {
    expect(normaliseJoinCode(" elm demo ")).toBe("ELM-DEMO");
    expect(normaliseJoinCode("oak__road!!")).toBe("OAK-ROAD");
    expect(normaliseJoinCode("---")).toBe("");
    expect(isValidJoinCode("ELM-DEMO")).toBe(true);
    expect(isValidJoinCode("A")).toBe(false);
    expect(isValidJoinCode("bad code")).toBe(false);
    const code = makeJoinCode("Leeds");
    expect(code).toMatch(/^LE-[A-Z2-9]{5}$/);
    expect(isValidJoinCode(code)).toBe(true);
    expect(makeJoinCode("123")).toMatch(/^WW-[A-Z2-9]{5}$/);
  });

  it("validates street creation", () => {
    expect(parseCreateStreet({ name: "  Oak   Road ", area: " Leeds " })).toEqual({ name: "Oak Road", area: "Leeds" });
    expect(() => parseCreateStreet({ name: "O", area: "Leeds" })).toThrow(InputError);
    expect(() => parseCreateStreet({ name: "Oak Road", area: "L".repeat(61) })).toThrow(/60 characters/);
    expect(() => parseCreateStreet(null)).toThrow(/valid request/i);
    expect(() => parseCreateStreet([])).toThrow(/valid request/i);
  });

  it("validates households, including coordinates that must come as a pair", () => {
    expect(parseAddHousehold({ displayName: " 28 " })).toEqual({
      displayName: "28",
      addressLabel: "",
      lat: undefined,
      lng: undefined,
    });
    expect(parseAddHousehold({ displayName: "28", addressLabel: "28 Oak Road", lat: 53.8, lng: -1.55 })).toMatchObject({
      lat: 53.8,
      lng: -1.55,
    });
    expect(() => parseAddHousehold({ displayName: "28", lat: 53.8 })).toThrow(/both a latitude and longitude/i);
    expect(() => parseAddHousehold({ displayName: "28", lat: 120, lng: -1.55 })).toThrow(/coordinates are not valid/i);
    expect(() => parseAddHousehold({ displayName: "" })).toThrow(/Home name is required/i);
    expect(() => parseAddHousehold({ displayName: "28", addressLabel: "x".repeat(81) })).toThrow(/80 characters/);
  });

  it("strips needs and messages from a safe check-in", () => {
    expect(
      parseCheckInInput({ householdId: "h1", status: "safe", needs: ["food"], message: "should go" }),
    ).toEqual({ householdId: "h1", status: "safe", needs: [], message: "" });
  });

  it("validates help requests", () => {
    expect(
      parseCheckInInput({
        householdId: "h1",
        status: "needs_help",
        needs: ["medicine", "food", "medicine"],
        message: "  Tablets   waiting  ",
      }),
    ).toEqual({ householdId: "h1", status: "needs_help", needs: ["food", "medicine"], message: "Tablets   waiting" });
    expect(() => parseCheckInInput({ householdId: "h1", status: "needs_help", needs: [], message: "" })).toThrow(
      /at least one kind of help/i,
    );
    expect(() => parseCheckInInput({ householdId: "h1", status: "needs_help", needs: ["money"] })).toThrow(
      /help you need/i,
    );
    expect(() => parseCheckInInput({ householdId: "h1", status: "needs_help", needs: "food" })).toThrow(
      /help you need/i,
    );
    expect(() => parseCheckInInput({ householdId: "h1", status: "unsure" })).toThrow(/I'm safe/i);
    expect(() =>
      parseCheckInInput({ householdId: "h1", status: "needs_help", needs: ["food"], message: "x".repeat(501) }),
    ).toThrow(/500 characters/);
  });

  it("validates alerts, visits, priority and household ids", () => {
    expect(parseAlertInput({ kind: "snow" })).toEqual({ kind: "snow" });
    expect(() => parseAlertInput({ kind: "flood" })).toThrow(/cold snap, snow or power cut/i);

    expect(parseVisitInput({ householdId: "h1", volunteerName: " Alex ", status: "assigned", note: "ignored" })).toEqual({
      householdId: "h1",
      volunteerName: "Alex",
      status: "assigned",
      note: "",
    });
    expect(
      parseVisitInput({ householdId: "h1", volunteerName: "Alex", status: "visited", note: " Left soup " }),
    ).toEqual({ householdId: "h1", volunteerName: "Alex", status: "visited", note: "Left soup" });
    expect(() =>
      parseVisitInput({ householdId: "h1", volunteerName: "Alex", status: "visited", note: "x".repeat(301) }),
    ).toThrow(/300 characters/);
    expect(() => parseVisitInput({ householdId: "h1", volunteerName: "", status: "assigned" })).toThrow(
      /Your name is required/i,
    );
    expect(() => parseVisitInput({ householdId: "h1", volunteerName: "Alex", status: "maybe" })).toThrow(
      /taking or completing/i,
    );

    expect(parsePriorityInput({ householdId: "h1", priority: true })).toEqual({ householdId: "h1", priority: true });
    expect(() => parsePriorityInput({ householdId: "h1", priority: "yes" })).toThrow(/true or false/i);
    expect(parseHouseholdId({ householdId: " h1 " })).toBe("h1");
    expect(() => parseHouseholdId({})).toThrow(/Home is required/i);
  });
});

describe("API response errors", () => {
  it("keeps the server message and structured visit-conflict details", async () => {
    const response = new Response(
      JSON.stringify({ error: "Sam is already visiting Grace Lin.", code: "taken", heldBy: "Sam" }),
      { status: 409, headers: { "Content-Type": "application/json" } },
    );
    const error = await apiResponseError(response);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect(error.status).toBe(409);
    expect(error.code).toBe("taken");
    expect(error.heldBy).toBe("Sam");
    expect(error.message).toContain("Sam");
  });

  it("gives a friendly fallback for a 429 or a non-JSON error", async () => {
    const limited = await apiResponseError(new Response("slow down", { status: 429 }));
    expect(limited.status).toBe(429);
    expect(limited.code).toBeUndefined();
    expect(limited.message).toMatch(/too many requests/i);

    const broken = await apiResponseError(new Response("<html>oops</html>", { status: 500 }));
    expect(broken.message).toBe("Something went wrong. Please try again.");
  });
});
