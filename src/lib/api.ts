import { NextResponse } from "next/server";
import { SupabaseNotConfiguredError } from "@/lib/supabase/server";
import { InputError } from "@/lib/validation";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Send a valid JSON body and try again.");
  }
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof InputError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof SupabaseNotConfiguredError) {
    return NextResponse.json({ error: error.message }, { status: 503 });
  }
  console.error("Unhandled API error", error);
  return NextResponse.json(
    { error: "Something went wrong on the server. Please try again." },
    { status: 500 },
  );
}

export function requireStreetId(street: { id: string } | null): string {
  if (!street) throw new ApiError(404, "That street link is not valid. Check the code and try again.");
  return street.id;
}
