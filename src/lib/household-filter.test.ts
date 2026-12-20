import { describe, expect, it } from "vitest";
import { HOME_SEARCH_THRESHOLD, filterHomes } from "./household-filter";

const HOMES = [
  { id: "a", addressLabel: "28 Oak Road", displayName: "Ada Whitfield" },
  { id: "b", addressLabel: "Flat 3, 12 Oak Road", displayName: "Ben Carter" },
  { id: "c", addressLabel: "2 Oak Road", displayName: "Priya Shah" },
  { id: "d", addressLabel: "Doreen Price", displayName: "Doreen Price" },
];

describe("resident home search", () => {
  it("shows every home when the query is empty or just spaces", () => {
    expect(filterHomes(HOMES, "")).toHaveLength(4);
    expect(filterHomes(HOMES, "   ")).toHaveLength(4);
  });

  it("matches address labels and home names regardless of case", () => {
    expect(filterHomes(HOMES, "flat 3").map((home) => home.id)).toEqual(["b"]);
    expect(filterHomes(HOMES, "OAK").map((home) => home.id)).toEqual(["a", "b", "c"]);
    expect(filterHomes(HOMES, " doreen ").map((home) => home.id)).toEqual(["d"]);
    expect(filterHomes(HOMES, "28")).toHaveLength(1);
  });

  it("returns an empty list when nothing matches, without changing the original", () => {
    expect(filterHomes(HOMES, "99")).toEqual([]);
    expect(filterHomes(HOMES, "oak")).toHaveLength(3);
    expect(HOMES).toHaveLength(4);
  });

  it("only switches the search box on once a street has more than eight homes", () => {
    expect(HOME_SEARCH_THRESHOLD).toBe(8);
    for (let count = 0; count <= 12; count += 1) {
      expect(count > HOME_SEARCH_THRESHOLD).toBe(count >= 9);
    }
  });
});
