import { NextResponse } from "next/server";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Tells the browser whether shared Supabase mode is available or demo mode should be used. */
export async function GET() {
  return NextResponse.json({ mode: isSupabaseServerConfigured() ? "supabase" : "demo" });
}
