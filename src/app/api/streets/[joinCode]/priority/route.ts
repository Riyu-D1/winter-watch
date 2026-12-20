import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody, requireStreetId } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireCoordinatorAccess } from "@/lib/supabase/coordinator";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi, householdBelongsToStreet } from "@/lib/supabase/street-lookup";
import { parsePriorityInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Coordinator only: requires a valid x-coordinator-pin header. */
export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "coordinator", joinCode);
    const input = parsePriorityInput(await readJsonBody(request));
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);
    await requireCoordinatorAccess(request, street as NonNullable<typeof street>);

    const belongs = await householdBelongsToStreet(supabase, streetId, input.householdId);
    if (!belongs) throw new ApiError(404, "That home is no longer on this street.");

    const { error } = await supabase
      .from("households")
      .update({ priority: input.priority })
      .eq("id", input.householdId)
      .eq("street_id", streetId);
    if (error) throw error;

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
