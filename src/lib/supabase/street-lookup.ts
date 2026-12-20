import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseJoinCode } from "@/lib/validation";

export interface ApiStreet {
  id: string;
  name: string;
  join_code: string;
  area: string;
  is_demo: boolean;
  /** Salted PBKDF2 hash of the coordinator PIN, or null for streets created before PINs existed. */
  coordinator_pin_hash: string | null;
}

/** Resolve a join code to an internal street id. Returns null when no street matches. */
export async function findStreetForApi(supabase: SupabaseClient, joinCode: string): Promise<ApiStreet | null> {
  const code = normaliseJoinCode(joinCode);
  if (!code) return null;
  const { data, error } = await supabase
    .from("streets")
    .select("id, name, join_code, area, is_demo, coordinator_pin_hash")
    .eq("join_code", code)
    .maybeSingle();
  if (error) {
    console.error("Street lookup failed", error.message);
    throw new Error("We couldn't find that street right now. Please try again.");
  }
  return (data as ApiStreet | null) ?? null;
}

/** Check that a household belongs to the street before changing it. */
export async function householdBelongsToStreet(
  supabase: SupabaseClient,
  streetId: string,
  householdId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("households")
    .select("id")
    .eq("id", householdId)
    .eq("street_id", streetId)
    .maybeSingle();
  if (error) {
    console.error("Household lookup failed", error.message);
    throw new Error("We couldn't check that home right now. Please try again.");
  }
  return Boolean(data);
}
