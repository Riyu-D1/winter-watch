import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody } from "@/lib/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { makeJoinCode, parseCreateStreet } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const input = parseCreateStreet(await readJsonBody(request));
    const supabase = getSupabaseAdmin();

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const joinCode = makeJoinCode(input.area);
      const { data, error } = await supabase
        .from("streets")
        .insert({ name: input.name, area: input.area, join_code: joinCode })
        .select("id, join_code")
        .single();

      if (!error && data) {
        return NextResponse.json({ streetId: data.id, joinCode: data.join_code }, { status: 201 });
      }
      if (error && error.code !== "23505") throw error;
    }

    throw new ApiError(409, "We couldn't create a unique street code. Please try again.");
  } catch (error) {
    return apiErrorResponse(error);
  }
}
