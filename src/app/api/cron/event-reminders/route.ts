import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendExpoPushNotifications } from "@/lib/push/send-expo-push";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Growth / re-engagement: pushes a "starts tomorrow" reminder to anyone who
// favorited an event, so a save never just silently expires unconverted.
// Same fail-closed CRON_SECRET auth and same 20–28h window as
// /api/cron/party-reminders (a daily run always catches "tomorrow" exactly
// once regardless of what time of day the cron fires), and the same
// sent-at guard pattern so a retried run can't double-push.
export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    console.error("[event-reminders] CRON_SECRET is not set — refusing to run unauthenticated.");
    return NextResponse.json({ error: "Server misconfigured: CRON_SECRET is not set" }, { status: 500 });
  }
  const authHeader = req.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  const windowStart = new Date(now.getTime() + 20 * 60 * 60 * 1000).toISOString();
  const windowEnd = new Date(now.getTime() + 28 * 60 * 60 * 1000).toISOString();

  const { data: events, error } = await admin
    .from("events")
    .select("id, title_en, title_ar, starts_at")
    .eq("status", "published")
    .gte("starts_at", windowStart)
    .lte("starts_at", windowEnd);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let sent = 0;
  let skipped = 0;

  for (const event of events ?? []) {
    const { data: favorites } = await admin
      .from("favorites")
      .select("id, user_id")
      .eq("event_id", event.id)
      .is("reminder_sent_at", null);

    for (const favorite of favorites ?? []) {
      const { data: tokens } = await admin
        .from("push_tokens")
        .select("expo_push_token")
        .eq("user_id", favorite.user_id);
      const expoTokens = (tokens ?? []).map((t) => t.expo_push_token).filter(Boolean) as string[];

      if (expoTokens.length === 0) {
        skipped++;
        // Still mark it sent — no device to reach, retrying daily forever
        // would just re-run this same no-op lookup for every future sweep.
        await admin.from("favorites").update({ reminder_sent_at: new Date().toISOString() }).eq("id", favorite.id);
        continue;
      }

      await sendExpoPushNotifications(
        expoTokens,
        "Starting tomorrow",
        `${event.title_en} is happening tomorrow — don't miss it!`,
        { type: "favorite_event_reminder", eventId: event.id }
      );
      sent++;
      await admin.from("favorites").update({ reminder_sent_at: new Date().toISOString() }).eq("id", favorite.id);
    }
  }

  return NextResponse.json({ eventsSwept: events?.length ?? 0, sent, skipped });
}
