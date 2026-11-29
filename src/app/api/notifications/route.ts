import { createClient } from "@/lib/supabase/server";
import { clampPagination } from "@/lib/pagination";
import { NextRequest, NextResponse } from "next/server";

// Lists the signed-in user's own in-app notifications (migration 026),
// newest first. RLS (notifications_select_own) is the real boundary;
// this route is unauthenticated-user-proof the same way every other
// "my own rows" list route in this app is (e.g. vendor/inquiries).
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const { page, limit, offset } = clampPagination(
    searchParams.get("page"),
    searchParams.get("limit"),
    { defaultLimit: 20, maxLimit: 50 }
  );

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [{ data, error, count }, { count: unreadCount }] = await Promise.all([
    supabase
      .from("notifications")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    notifications: data,
    total: count,
    unreadCount: unreadCount ?? 0,
    page,
    limit,
    pages: Math.ceil((count ?? 0) / limit),
  });
}
