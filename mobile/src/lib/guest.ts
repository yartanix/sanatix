import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

// Mirrors src/lib/supabase/guest.ts on the web — same anonymous-sign-in
// approach, same existing-session guard so repeated taps don't stack
// anonymous identities. Rides the same handle_new_user() trigger
// (migration 028) and the same auth.uid()-keyed RLS policies, so a
// guest here is no different, server-side, than a guest on the web.
export async function continueAsGuest() {
  const {
    data: { session: existing },
  } = await supabase.auth.getSession();
  if (existing) return { session: existing, error: null };
  const { data, error } = await supabase.auth.signInAnonymously();
  return { session: data.session, error };
}

export function isGuestUser(user: Pick<User, "is_anonymous"> | null | undefined): boolean {
  return !!user?.is_anonymous;
}
