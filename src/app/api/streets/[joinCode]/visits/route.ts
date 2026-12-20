import { NextResponse } from "next/server";
import { apiErrorResponse, ApiError, readJsonBody, requireStreetId } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { formatVisitConflict, getVisitConflict, isVisitStale } from "@/lib/status";
import { requireCoordinatorAccess } from "@/lib/supabase/coordinator";
import { broadcastStreetRefresh, getSupabaseAdmin } from "@/lib/supabase/server";
import { findStreetForApi, householdBelongsToStreet } from "@/lib/supabase/street-lookup";
import type { VisitStatus } from "@/lib/types";
import { parseVisitInput } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * Assign or complete a visit.
 *
 * Volunteers do not need a PIN: they can take an open visit or complete the
 * visit they hold. Taking a visit that is assigned to another volunteer (or
 * one already visited) returns 409 with `code` and `heldBy`. The coordinator
 * can reassign by sending the PIN and `assignedByCoordinator: true`.
 */
export async function POST(request: Request, context: { params: Promise<{ joinCode: string }> }) {
  try {
    const { joinCode } = await context.params;
    enforceRateLimit(request, "write", joinCode);
    const raw = await readJsonBody(request);
    const input = parseVisitInput(raw);
    const wantsCoordinator =
      typeof raw === "object" && raw !== null && (raw as { assignedByCoordinator?: unknown }).assignedByCoordinator === true;

    const supabase = getSupabaseAdmin();
    const street = await findStreetForApi(supabase, joinCode);
    const streetId = requireStreetId(street);
    if (!street) throw new Error("Street missing after lookup.");

    let assignedByCoordinator = false;
    if (wantsCoordinator) {
      await requireCoordinatorAccess(request, street);
      assignedByCoordinator = true;
    }

    const belongs = await householdBelongsToStreet(supabase, streetId, input.householdId);
    if (!belongs) throw new ApiError(404, "That home is no longer on this street.");

    const [householdResult, existingResult, checkInResult] = await Promise.all([
      supabase.from("households").select("display_name").eq("id", input.householdId).eq("street_id", streetId).maybeSingle(),
      supabase
        .from("visits")
        .select("id, status, volunteer_name, updated_at")
        .eq("household_id", input.householdId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("check_ins")
        .select("created_at")
        .eq("household_id", input.householdId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (householdResult.error) throw householdResult.error;
    if (existingResult.error) throw existingResult.error;
    if (checkInResult.error) throw checkInResult.error;

    const displayName =
      (householdResult.data as { display_name?: string } | null)?.display_name ?? "this home";
    const existing = existingResult.data as
      | { id: string; status: string; volunteer_name: string; updated_at: string }
      | null;
    const latestCheckIn = checkInResult.data as { created_at: string } | null;

    // A visit completed before the resident's latest check-in belongs to an
    // older request, so it neither blocks a new visit nor counts as current.
    const stale =
      existing !== null &&
      isVisitStale(
        { updatedAt: existing.updated_at, status: existing.status as VisitStatus },
        latestCheckIn ? { createdAt: latestCheckIn.created_at } : null,
      );
    const activeExisting = stale ? null : existing;

    const conflict = getVisitConflict(
      { volunteerName: input.volunteerName, status: input.status, assignedByCoordinator },
      activeExisting ? { status: activeExisting.status as VisitStatus, volunteerName: activeExisting.volunteer_name } : null,
    );
    if (conflict) {
      throw new ApiError(409, formatVisitConflict(conflict, displayName), {
        code: conflict.kind,
        heldBy: conflict.heldBy,
      });
    }

    const row = {
      household_id: input.householdId,
      volunteer_name: input.volunteerName,
      status: input.status,
      note: input.note,
      updated_at: new Date().toISOString(),
    };

    if (activeExisting) {
      const { error } = await supabase.from("visits").update(row).eq("id", activeExisting.id);
      if (error) throw error;
    } else {
      const { error } = await supabase.from("visits").insert(row);
      if (error) throw error;
    }

    await broadcastStreetRefresh(streetId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
