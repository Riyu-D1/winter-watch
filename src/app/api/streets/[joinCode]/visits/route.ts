import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody, requireStreetId } from "@/lib/api";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi, householdBelongsToStreet } from "@/lib/supabase/street-lookup";
import { parseVisitInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    const input = parseVisitInput(await readJsonBody(request));
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);

    const belongs = await householdBelongsToStreet(supabase, streetId, input.householdId);
    if (!belongs) throw new ApiError(404, "That home is no longer on this street.");

    const [existingResult, checkInResult] = await Promise.all([
      supabase
        .from("visits")
        .select("id, status, updated_at")
        .eq("household_id", input.householdId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("check_ins")
        .select("created_at")
        .eq("household_id", input.householdId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (existingResult.error) throw existingResult.error;
    if (checkInResult.error) throw checkInResult.error;

    const existing = existingResult.data as { id: string; status: string; updated_at: string } | null;
    const latestCheckIn = checkInResult.data as { created_at: string } | null;
    // A visit completed before the resident's latest check-in belongs to an
    // older request, so a volunteer may take the new one. On an exact
    // same-millisecond tie, a finished visit still belongs to the older request.
    const visitTime = existing ? Date.parse(existing.updated_at) : Number.NaN;
    const checkInTime = latestCheckIn ? Date.parse(latestCheckIn.created_at) : Number.NaN;
    const stale =
      existing !== null &&
      latestCheckIn !== null &&
      !Number.isNaN(visitTime) &&
      !Number.isNaN(checkInTime) &&
      (visitTime < checkInTime || (visitTime === checkInTime && existing.status === "visited"));
    const activeExisting = stale ? null : existing;

    if (input.status === "assigned" && activeExisting?.status === "visited") {
      throw new ApiError(409, "This visit has already been marked as visited.");
    }

    const row = {
      household_id: input.householdId,
      volunteer_name: input.volunteerName,
      status: input.status,
      note: input.note,
      updated_at: new Date().toISOString(),
    };

    if (activeExisting) {
      const { error } = await supabase.from("visits").update(row).eq("id", activeExisting.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("visits").insert(row);
      if (error) throw error;
    }

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
