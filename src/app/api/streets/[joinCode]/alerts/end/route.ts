import { NextResponse } from "next/server";
import { apiErrorResponse, requireStreetId } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { requireCoordinatorAccess } from "@/lib/supabase/coordinator";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi } from "@/lib/supabase/street-lookup";

export const dynamic = "force-dynamic";

/** Coordinator only: requires a valid x-coordinator-pin header. */
export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "coordinator", joinCode);
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);
    await requireCoordinatorAccess(request, street as NonNullable<typeof street>);

    const { error } = await supabase
      .from("alerts")
      .update({ ended_at: new Date().toISOString() })
      .eq("street_id", streetId)
      .is("ended_at", null);
    if (error) throw error;

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
