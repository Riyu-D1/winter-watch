import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody, requireStreetId } from "@/lib/api";
import { DEMO_CENTER, getStreetCenter } from "@/lib/demo-seed";
import { MAX_HOUSEHOLDS_PER_STREET, STREET_FULL_MESSAGE } from "@/lib/limits";
import { enforceRateLimit } from "@/lib/rate-limit";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi } from "@/lib/supabase/street-lookup";
import { parseAddHousehold } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "join", joinCode);
    const input = parseAddHousehold(await readJsonBody(request));
    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);
    if (!street) throw new ApiError(404, "That street link is not valid.");

    const { data: existing, error: countError } = await supabase
      .from("households")
      .select("id")
      .eq("street_id", streetId);
    if (countError) throw countError;
    if ((existing?.length ?? 0) >= MAX_HOUSEHOLDS_PER_STREET) {
      throw new ApiError(409, STREET_FULL_MESSAGE, { code: "street_full" });
    }

    const center = street.is_demo ? DEMO_CENTER : getStreetCenter(streetId);
    const index = existing?.length ?? 0;
    const angle = index * 2.399963229728653;
    const radius = 0.00035 + 0.00017 * Math.sqrt(index);
    const lat = input.lat ?? center.lat + Math.sin(angle) * radius;
    const lng = input.lng ?? center.lng + Math.cos(angle) * radius * 1.45;

    const { data, error } = await supabase
      .from("households")
      .insert({
        street_id: streetId,
        display_name: input.displayName,
        address_label: input.addressLabel || input.displayName,
        lat,
        lng,
        priority: false,
        notes: "",
      })
      .select("id")
      .single();
    if (error || !data) throw error ?? new Error("Household insert returned no row.");

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ householdId: data.id }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
