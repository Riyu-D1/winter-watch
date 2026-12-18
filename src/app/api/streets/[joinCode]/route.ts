import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError } from "@/lib/api";
import { loadStreetSnapshot } from "@/lib/supabase/snapshot";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    const snapshot = await loadStreetSnapshot(joinCode);
    if (!snapshot) throw new ApiError(404, "That street link is not valid. Check the code and try again.");
    return NextResponse.json({ snapshot });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
