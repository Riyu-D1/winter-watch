import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody, requireStreetId } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi, householdBelongsToStreet } from "@/lib/supabase/street-lookup";
import { parseCheckInInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Residents check in without an account or PIN. */
export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "join", joinCode);
    const input = parseCheckInInput(await readJsonBody(request));
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);

    const belongs = await householdBelongsToStreet(supabase, streetId, input.householdId);
    if (!belongs) throw new ApiError(404, "That home is no longer on this street. Choose your home again.");

    const { error } = await supabase.from("check_ins").insert({
      household_id: input.householdId,
      status: input.status,
      needs: input.needs,
      message: input.message,
    });
    if (error) throw error;

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
