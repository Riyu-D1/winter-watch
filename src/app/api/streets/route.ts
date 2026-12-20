import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody } from "@/lib/api";
import { hashPin, makePin } from "@/lib/pin";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { makeJoinCode, parseCreateStreet } from "@/lib/validation";

export const dynamic = "force-dynamic";

interface InsertError {
  code?: string;
  message?: string;
}

function isMissingPinColumn(error: InsertError): boolean {
  return error.code === "42703" || error.code === "PGRST204" || /coordinator_pin_hash/i.test(error.message ?? "");
}

/**
 * Create a street. The coordinator PIN is generated here, stored only as a
 * salted PBKDF2 hash, and returned once in this response. It is never shown
 * again or included in any snapshot.
 */
export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "create");
    const input = parseCreateStreet(await readJsonBody(request));
    const supabase = getSupabaseAdmin();
    const coordinatorPin = makePin();
    const pinHash = await hashPin(coordinatorPin);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const joinCode = makeJoinCode(input.area);
      const { data, error } = await supabase
        .from("streets")
        .insert({ name: input.name, area: input.area, join_code: joinCode, coordinator_pin_hash: pinHash })
        .select("id, join_code")
        .single();

      if (!error && data) {
        return NextResponse.json(
          { streetId: data.id, joinCode: data.join_code, coordinatorPin },
          { status: 201 },
        );
      }
      if (error && error.code === "23505") continue;
      if (error && isMissingPinColumn(error)) {
        throw new ApiError(
          503,
          "Shared mode needs the coordinator PIN database migration. Apply supabase/migrations/20261218000100_coordinator_pin.sql and try again.",
          { code: "migration_missing" },
        );
      }
      throw error;
    }

    throw new ApiError(409, "We couldn't create a unique street code. Please try again.");
  } catch (error) {
    return apiErrorResponse(error);
  }
}
