import { NextResponse } from "next/server";
import { apiErrorResponse, readJsonBody, requireStreetId } from "@/lib/api";
import { formatAlertTitle } from "@/lib/status";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi } from "@/lib/supabase/street-lookup";
import { parseAlertInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    const { kind } = parseAlertInput(await readJsonBody(request));
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);
    if (!street) throw new Error("Street missing after lookup.");

    const now = new Date().toISOString();
    const { error: endError } = await supabase
      .from("alerts")
      .update({ ended_at: now })
      .eq("street_id", streetId)
      .is("ended_at", null);
    if (endError) throw endError;

    const { error } = await supabase.from("alerts").insert({
      street_id: streetId,
      kind,
      message: formatAlertTitle(kind, street.name),
      started_at: now,
      ended_at: null,
    });
    if (error) throw error;

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
