import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsAppTemplate } from "@/lib/notifications/messaging";
import { sendExpoPushNotifications } from "@/lib/push/send-expo-push";

/*
 * ─── Release tester reminders ─────────────────────────────────────────
 *
 * Fahoood's instruction (Dec 2026): whenever a new version of either
 * mobile app ships, every tester should get a reminder to update and
 * keep testing. Triggered automatically from CI — see the "Notify
 * testers" step added to mobile-ci.yml / mobile-supplier-ci.yml, which
 * POSTs to /api/internal/notify-testers right after a production build
 * is successfully submitted to the store.
 *
 * Three channels, same fail-closed pattern as everywhere else in this
 * codebase (Resend / WhatsApp Cloud API / Moyasar): a channel that isn't
 * configured, or that a given tester has no contact info for, is
 * silently skipped rather than treated as an error.
 *
 *   - Email always fires (every app_testers row requires an email) via
 *     Resend, same sender identity as the account-manager agent.
 *   - WhatsApp fires only for testers with a phone number on file, and
 *     only once WHATSAPP_TEMPLATE_VERSION_UPDATE is approved in Meta
 *     Business Manager (a template named "sanatix_version_update" with
 *     two body variables: app name, version — approve it once, no code
 *     change needed after that).
 *   - In-app push fires only for testers with a user_id on file who also
 *     have at least one registered Expo push token (migration 012).
 */

const FROM_EMAIL = "support@sanatix.net";
const FROM_NAME = "Sanatix Release Notes";

export type AppSlug = "sanatix" | "sanatix-supplier";

const APP_DISPLAY_NAME: Record<AppSlug, string> = {
  sanatix: "Sanatix",
  "sanatix-supplier": "Sanatix Supplier",
};

// Where a tester actually installs the update from — Play Store's
// internal/closed testing opt-in link is what testers already used to
// join, so it's also the right link to send them back to for an update
// (unlike a direct store listing URL, which won't offer a pre-release
// build to someone who isn't opted in).
const PLAY_TESTING_URL: Record<AppSlug, string> = {
  sanatix: "https://play.google.com/apps/testing/net.sanatix.app",
  "sanatix-supplier": "https://play.google.com/apps/testing/net.sanatix.supplier",
};

interface Tester {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  user_id: string | null;
}

export interface NotifyTestersResult {
  app: AppSlug;
  version: string;
  testers: number;
  email: { sent: number; failed: number };
  whatsapp: { sent: number; skipped: number; failed: number };
  push: { sent: number; skipped: number };
  errors: string[];
}

async function loadTesters(appSlug: AppSlug): Promise<Tester[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("app_testers")
    .select("id, email, name, phone, user_id")
    .eq("app", appSlug);

  if (error) {
    console.error("[notify-testers] failed to load app_testers:", error.message);
    return [];
  }
  return (data ?? []) as Tester[];
}

async function sendTesterEmail(
  tester: Tester,
  appName: string,
  version: string,
  testingUrl: string
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: "RESEND_API_KEY not set" };

  const greeting = tester.name ? `Hi ${tester.name},` : "Hi,";
  const subject = `${appName} v${version} is ready to test`;
  const text = `${greeting}

A new build of ${appName} (v${version}) just went out to the closed testing track on Google Play.

Please update to the latest version and keep testing — your feedback on this build really helps:
${testingUrl}

If the Play Store doesn't show an update yet, give it a few minutes and refresh, or open the app and check for updates manually.

Thanks for testing!
The Sanatix team`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: `${FROM_NAME} <${FROM_EMAIL}>`,
        to: [tester.email],
        reply_to: FROM_EMAIL,
        subject,
        text,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return { ok: false, error: `Resend ${res.status}: ${body.slice(0, 300)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

async function loadPushTokens(userId: string): Promise<string[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("push_tokens")
    .select("expo_push_token")
    .eq("user_id", userId);
  if (error || !data) return [];
  return data.map((r) => r.expo_push_token as string);
}

export async function notifyTesters(appSlug: AppSlug, version: string): Promise<NotifyTestersResult> {
  const appName = APP_DISPLAY_NAME[appSlug];
  const testingUrl = PLAY_TESTING_URL[appSlug];

  const result: NotifyTestersResult = {
    app: appSlug,
    version,
    testers: 0,
    email: { sent: 0, failed: 0 },
    whatsapp: { sent: 0, skipped: 0, failed: 0 },
    push: { sent: 0, skipped: 0 },
    errors: [],
  };

  const testers = await loadTesters(appSlug);
  result.testers = testers.length;

  for (const tester of testers) {
    const emailRes = await sendTesterEmail(tester, appName, version, testingUrl);
    if (emailRes.ok) {
      result.email.sent += 1;
    } else {
      result.email.failed += 1;
      result.errors.push(`email:${tester.email}:${emailRes.error}`);
    }

    if (tester.phone) {
      const waRes = await sendWhatsAppTemplate(
        tester.phone,
        process.env.WHATSAPP_TEMPLATE_VERSION_UPDATE || "sanatix_version_update",
        [appName, version]
      );
      if (waRes.ok) result.whatsapp.sent += 1;
      else if (waRes.skipped) result.whatsapp.skipped += 1;
      else {
        result.whatsapp.failed += 1;
        result.errors.push(`whatsapp:${tester.phone}:${waRes.error}`);
      }
    } else {
      result.whatsapp.skipped += 1;
    }

    if (tester.user_id) {
      const tokens = await loadPushTokens(tester.user_id);
      if (tokens.length > 0) {
        await sendExpoPushNotifications(
          tokens,
          `${appName} v${version} is ready to test`,
          "Update now and keep testing — tap for details.",
          { type: "tester_version_update", app: appSlug, version }
        );
        result.push.sent += 1;
      } else {
        result.push.skipped += 1;
      }
    } else {
      result.push.skipped += 1;
    }
  }

  return result;
}
