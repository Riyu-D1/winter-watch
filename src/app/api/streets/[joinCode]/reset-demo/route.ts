import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, requireStreetId } from "@/lib/api";
import { DEMO_JOIN_CODE, createDemoSeed } from "@/lib/demo-seed";
import { enforceRateLimit } from "@/lib/rate-limit";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi } from "@/lib/supabase/street-lookup";

export const dynamic = "force-dynamic";

/** Restores the sample data on the demo street. Other streets are refused. */
export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "write", joinCode);
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);
    if (!street) throw new ApiError(404, "That street link is not valid.");
    if (!street.is_demo || street.join_code !== DEMO_JOIN_CODE) {
      throw new ApiError(403, "Only the demo street can be reset.");
    }

    const fresh = createDemoSeed();

    // Check-ins and visits cascade when their demo households are removed.
    const { error: householdDeleteError } = await supabase.from("households").delete().eq("street_id", streetId);
    if (householdDeleteError) throw householdDeleteError;
    const { error: alertDeleteError } = await supabase.from("alerts").delete().eq("street_id", streetId);
    if (alertDeleteError) throw alertDeleteError;

    const { error: householdInsertError } = await supabase.from("households").insert(
      fresh.households.map((household) => ({
        id: household.id,
        street_id: streetId,
        display_name: household.displayName,
        address_label: household.addressLabel,
        lat: household.lat,
        lng: household.lng,
        priority: household.priority,
        notes: household.notes,
        created_at: household.createdAt,
      })),
    );
    if (householdInsertError) throw householdInsertError;

    const { error: checkInInsertError } = await supabase.from("check_ins").insert(
      fresh.checkIns.map((checkIn) => ({
        id: checkIn.id,
        household_id: checkIn.householdId,
        status: checkIn.status,
        needs: checkIn.needs,
        message: checkIn.message,
        created_at: checkIn.createdAt,
      })),
    );
    if (checkInInsertError) throw checkInInsertError;

    if (fresh.visits.length > 0) {
      const { error: visitInsertError } = await supabase.from("visits").insert(
        fresh.visits.map((visit) => ({
          id: visit.id,
          household_id: visit.householdId,
          volunteer_name: visit.volunteerName,
          status: visit.status,
          note: visit.note,
          updated_at: visit.updatedAt,
        })),
      );
      if (visitInsertError) throw visitInsertError;
    }

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
