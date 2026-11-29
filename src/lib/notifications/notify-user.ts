import { createAdminClient } from "@/lib/supabase/admin";
import { sendExpoPushNotifications } from "@/lib/push/send-expo-push";

/**
 * Notifies a user through both channels this app has: a persisted in-app
 * notification row (migration 026, `notifications` — shown in the bell
 * menu regardless of platform or push permission) and, if they have any
 * registered devices, a push through the existing Expo infra (migration
 * 012, `push_tokens`).
 *
 * Used for every cross-user case — a vendor hearing about a new inquiry,
 * an organizer hearing a vendor responded, a vendor hearing about a new
 * review, a favorited event's "starts tomorrow" reminder — where the
 * recipient isn't the signed-in caller, so this needs the service-role
 * client the same way `notifyHostOfRsvp`
 * (src/app/api/rsvp/[token]/route.ts) already does.
 *
 * Best-effort and silent: neither channel failing should ever surface as
 * an error to whoever triggered it (the inquiry/review/response/favorite
 * itself already succeeded by the time this runs). Callers should invoke
 * this from inside Next's `after()` so it isn't frozen mid-flight on
 * serverless, same pattern as the RSVP route.
 */
export async function notifyUser(
  userId: string,
  type: string,
  title: string,
  body: string,
  data?: Record<string, unknown>
): Promise<void> {
  const admin = createAdminClient();

  try {
    const { error } = await admin.rpc("create_notification", {
      p_user_id: userId,
      p_type: type,
      p_title: title,
      p_body: body,
      p_data: data ?? {},
    });
    if (error) console.error("notifyUser: create_notification failed:", error.message);
  } catch (err) {
    console.error("notifyUser: create_notification threw:", err);
  }

  try {
    const { data: tokens, error } = await admin
      .from("push_tokens")
      .select("expo_push_token")
      .eq("user_id", userId);

    if (error) {
      console.error("notifyUser: failed to look up push tokens:", error.message);
      return;
    }
    const expoTokens = (tokens ?? []).map((t) => t.expo_push_token).filter(Boolean) as string[];
    if (expoTokens.length === 0) return;

    await sendExpoPushNotifications(expoTokens, title, body, data);
  } catch (err) {
    console.error("notifyUser: push send threw:", err);
  }
}
