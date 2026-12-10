import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createCookieClient } from "@/lib/supabase/server";

/**
 * Authenticates an API route request from EITHER caller:
 *   - the web app, which has no Authorization header and relies on the
 *     cookie-based session `createClient()` (lib/supabase/server.ts)
 *     already reads;
 *   - the mobile app, which has no cookies for sanatix.net at all (it's
 *     a separate origin) and instead sends the user's Supabase access
 *     token as `Authorization: Bearer <token>` (the same token the
 *     mobile client already holds from `supabase.auth.getSession()`).
 *
 * Returns a Supabase client whose PostgREST/RPC calls run as that user
 * (so RLS applies exactly as it would for either caller) plus the
 * resolved user, or `{ user: null }` if neither a valid session nor a
 * valid bearer token was present.
 *
 * Added for POST /api/bookings/[id]/checkout, the first endpoint the
 * mobile app needs that must run server-side (it calls the Lite
 * payment provider with a secret API key) rather than going straight
 * to Supabase the way the rest of the mobile app's reads/writes do.
 */
export async function getAuthedClient(req: Request) {
  const authHeader = req.headers.get("authorization") ?? req.headers.get("Authorization");
  const bearerMatch = authHeader?.match(/^Bearer\s+(.+)$/i);
  const token = bearerMatch?.[1];

  if (token) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createSupabaseClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // auth.getUser(token) validates the JWT against the auth server
    // directly (independent of the client's own session storage, which
    // this stateless client doesn't use) — this is what actually proves
    // the bearer token is a real, live Sanatix session and not just a
    // well-formed JWT.
    const { data: { user } } = await supabase.auth.getUser(token);
    return { supabase, user };
  }

  const supabase = await createCookieClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}
