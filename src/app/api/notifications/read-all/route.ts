import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// Marks every one of the signed-in user's own unread notifications read
// in a single round trip via mark_all_notifications_read() (migration
// 026) — a SECURITY INVOKER function, so RLS (notifications_update_own)
// is still what actually enforces "only your own rows".
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}
