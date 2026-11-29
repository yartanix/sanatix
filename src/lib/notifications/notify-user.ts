import { createAdminClient } from "@/lib/supabase/admin";
import { sendExpoPushNotifications } from "@/lib/push/send-expo-push";

/**
 * Looks up every push token this user has registered (migration 012,
 * `push_tokens`) and sends them all the same notification. Used for the
 * cross-user cases — a vendor hearing about a new inquiry, an organizer
 * hearing a vendor responded, a vendor hearing about a new review — where
 * the recipient isn't the signed-in caller, so this needs the service-role
 * client the same way `notifyHostOfRsvp` (src/app/api/rsvp/[token]/route.ts)
 * already does.
 *
 * Best-effort and silent: a notification failing to send must never surface
 * as an error to whoever triggered it (the inquiry/review/response itself
 * already succeeded by the time this runs). Callers should invoke this from
 * inside Next's `after()` so it isn't frozen mid-flight on serverless, same
 * pattern as the RSVP route.
 */
export async function notifyUserPush(
  userId: string,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: tokens, error } = await admin
      .from("push_tokens")
      .select("expo_push_token")
      .eq("user_id", userId);

    if (error) {
      console.error("notifyUserPush: failed to look up push tokens:", error.message);
      return;
    }
    const expoTokens = (tokens ?? []).map((t) => t.expo_push_token).filter(Boolean) as string[];
    if (expoTokens.length === 0) return;

    await sendExpoPushNotifications(expoTokens, title, body, data);
  } catch (err) {
    console.error("notifyUserPush threw:", err);
  }
}
