import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

/**
 * Starts (or silently resumes) a guest session via Supabase anonymous
 * auth, so an unregistered visitor can browse and book without creating
 * an account first.
 *
 * The resulting session is a real `auth.users` row (`is_anonymous:
 * true`) with a normal JWT, so it satisfies `bookings.user_id`'s NOT
 * NULL foreign key and every RLS policy keyed on `auth.uid()` with zero
 * schema or policy changes — `handle_new_user()` (migration 028) fires
 * on this insert exactly like a real sign-up and gives the guest a
 * working `profiles` row (role defaults to `customer`).
 *
 * Requires "Allow anonymous sign-ins" to be turned on for this project
 * under Supabase Dashboard → Authentication → Sign In / Providers →
 * Anonymous Sign-Ins (not exposed through any Supabase MCP tool, so it
 * has to be flipped there directly).
 */
export async function continueAsGuest() {
  const supabase = createClient();

  // Don't stack a second anonymous identity on top of an existing
  // session — guest or real, whatever's already there is kept.
  const { data: { session: existing } } = await supabase.auth.getSession();
  if (existing) return { session: existing, error: null };

  const { data, error } = await supabase.auth.signInAnonymously();
  return { session: data.session, error };
}

/** True for a guest (anonymous) session; false for a real account or none. */
export function isGuestUser(user: Pick<User, "is_anonymous"> | null | undefined): boolean {
  return !!user?.is_anonymous;
}
