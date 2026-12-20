import type { Household } from "./types";

/** The resident home list gets a search box once a street grows past this many homes. */
export const HOME_SEARCH_THRESHOLD = 8;

/** Case-insensitive match on address label and home name. */
export function filterHomes<T extends Pick<Household, "addressLabel" | "displayName">>(homes: T[], query: string): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return homes;
  return homes.filter(
    (home) => home.addressLabel.toLowerCase().includes(needle) || home.displayName.toLowerCase().includes(needle),
  );
}
