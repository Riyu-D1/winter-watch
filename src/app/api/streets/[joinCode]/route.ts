import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { loadStreetSnapshot } from "@/lib/supabase/snapshot";

export const dynamic = "force-dynamic";

/**
 * Public snapshot of a street. Without a valid coordinator PIN the response
 * omits coordinator notes and rounds coordinates to three decimal places; the
 * `unlocked` flag tells the coordinator page whether its PIN was accepted.
 */
export async function GET(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "read", joinCode);
    const pin = request.headers.get("x-coordinator-pin");
    const snapshot = await loadStreetSnapshot(joinCode, pin);
    if (!snapshot) throw new ApiError(404, "That street link is not valid. Check the code and try again.");
    return NextResponse.json({ snapshot });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
