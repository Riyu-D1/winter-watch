import { NextResponse } from "next/server";
import { CoordinatorAuthError } from "@/lib/supabase/coordinator";
import { SupabaseNotConfiguredError } from "@/lib/supabase/server";
import { InputError } from "@/lib/validation";

export class ApiError extends Error {
  status: number;
  code?: string;
  heldBy?: string;
  retryAfterSeconds?: number;

  constructor(
    status: number,
    message: string,
    details: { code?: string; heldBy?: string; retryAfterSeconds?: number } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = details.code;
    this.heldBy = details.heldBy;
    this.retryAfterSeconds = details.retryAfterSeconds;
  }
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, "Send a valid JSON body and try again.");
  }
}

function errorBody(error: string, details: { code?: string; heldBy?: string; retryAfterSeconds?: number }): Record<string, unknown> {
  const body: Record<string, unknown> = { error };
  if (details.code) body.code = details.code;
  if (details.heldBy) body.heldBy = details.heldBy;
  if (details.retryAfterSeconds) body.retryAfterSeconds = details.retryAfterSeconds;
  return body;
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    const response = NextResponse.json(errorBody(error.message, error), { status: error.status });
    if (error.status === 429 && error.retryAfterSeconds) {
      response.headers.set("Retry-After", String(error.retryAfterSeconds));
    }
    return response;
  }
  if (error instanceof CoordinatorAuthError) {
    return NextResponse.json(errorBody(error.message, { code: error.code }), { status: error.status });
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
