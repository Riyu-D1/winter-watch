import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let adminClient: SupabaseClient | null = null;

/**
 * Server-only Supabase client. Throws when Supabase is not fully configured.
 * The service role key must never be imported into a client component.
 */
export function isSupabaseServerConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      "Shared mode is not set up on this server. Add the Supabase environment variables, or use demo mode in the browser.",
    );
    this.name = "SupabaseNotConfiguredError";
  }
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new SupabaseNotConfiguredError();
  }
  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return adminClient;
}

/**
 * Tell browsers subscribed to this street that data changed. Only the street id
 * is broadcast; clients then re-fetch through the API. This keeps private rows
 * behind RLS instead of exposing them through Realtime Postgres Changes.
 */
export async function broadcastStreetRefresh(streetId: string): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Holds either the publishable key (sb_publishable_...) or the legacy anon key.
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publicKey) return;

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: {
        // Supabase's REST example sends the key on `apikey`. New publishable keys
        // are not JWTs, so they must not be sent as an Authorization Bearer token.
        apikey: publicKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `street:${streetId}`,
            event: "refresh",
            payload: { streetId },
            private: false,
          },
        ],
      }),
    });
    if (!response.ok) {
      console.warn(`Realtime broadcast returned ${response.status}; clients will refresh on their next action or focus.`);
    }
  } catch (error) {
    console.warn("Realtime broadcast failed; clients will refresh on their next action or focus.", error);
  }
}
