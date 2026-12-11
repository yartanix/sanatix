import { createAdminClient } from "@/lib/supabase/admin";
import { sendExpoPushNotifications } from "@/lib/push/send-expo-push";
import { NextRequest, NextResponse, after } from "next/server";
import { timingSafeEqual, createHmac } from "node:crypto";

// Meta's Cloud API webhook for inbound WhatsApp events. Two jobs:
//
// 1. GET — the one-time (and re-verifiable) handshake Meta's console
//    performs when you register/change the callback URL: echo back
//    hub.challenge if hub.verify_token matches what's configured.
//
// 2. POST — every inbound event (a message, a button tap, a delivery
//    status update). This route acts on two kinds of event, both part
//    of Phase 1 of the WhatsApp integration roadmap: a quick-reply
//    button tap on an interactive RSVP template, and a template
//    delivery/read receipt (migration 041's apply_whatsapp_status).
//    Everything else is acknowledged (200) and ignored, since Meta
//    retries undelivered webhooks and a non-200 response just causes
//    needless retries.
//
// Nothing here is reachable/testable until Fahoood's Meta Business
// Manager verification (see the strategy doc) is done and this URL is
// registered as the app's webhook callback with WHATSAPP_WEBHOOK_VERIFY_TOKEN
// as the verify token and WHATSAPP_APP_SECRET set to the app's secret
// (used below to verify Meta's request signature) — both are business/
// console steps, not something this code can do on its own.

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const verifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (!verifyToken) {
    console.error("[whatsapp webhook] WHATSAPP_WEBHOOK_VERIFY_TOKEN is not set.");
    return new NextResponse("Server misconfigured", { status: 500 });
  }

  if (mode === "subscribe" && token === verifyToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

// Meta signs every POST with HMAC-SHA256 of the raw body, using the
// app secret, as `X-Hub-Signature-256: sha256=<hex>`. Verifying this is
// what stops anyone who finds this URL from forging RSVP replies —
// unlike the public RSVP route (token-in-URL is the credential), this
// endpoint has no per-request secret in the URL itself, so the
// signature check IS the auth boundary here.
function isValidSignature(rawBody: string, signatureHeader: string | null): boolean {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  if (!appSecret || !signatureHeader) return false;

  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
  const provided = signatureHeader.replace(/^sha256=/, "");

  // Lengths can differ (a forged/truncated header) — guard before
  // timingSafeEqual, which throws on mismatched buffer lengths rather
  // than returning false.
  const expectedBuf = Buffer.from(expected, "hex");
  const providedBuf = Buffer.from(provided, "hex");
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}

// A quick-reply button's text/payload maps to an RSVP status. Meta
// delivers a template's approved button text as typed when the
// template was created — Sanatix controls what that text says, so
// this just needs to recognize whatever English/Arabic wording the
// approved template actually uses. Matches loosely (case-insensitive,
// substring) so small wording differences between what gets approved
// and what's listed here don't silently break RSVP capture.
function rsvpStatusFromButton(text: string): "yes" | "no" | "maybe" | null {
  const normalized = text.trim().toLowerCase();
  if (/(^|\b)(yes|نعم|موافق)(\b|$)/.test(normalized)) return "yes";
  if (/(^|\b)(no|لا)(\b|$)/.test(normalized)) return "no";
  if (/(^|\b)(maybe|ربما)(\b|$)/.test(normalized)) return "maybe";
  return null;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  if (!isValidSignature(rawBody, req.headers.get("x-hub-signature-256"))) {
    console.error("[whatsapp webhook] invalid or missing signature — rejecting.");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  const body = JSON.parse(rawBody);
  const admin = createAdminClient();

  try {
    const entries = body?.entry ?? [];
    for (const entry of entries) {
      for (const change of entry?.changes ?? []) {
        const messages = change?.value?.messages ?? [];
        for (const message of messages) {
          await handleInboundMessage(admin, message);
        }

        const statuses = change?.value?.statuses ?? [];
        for (const status of statuses) {
          await handleStatusUpdate(admin, status);
        }
      }
    }
  } catch (err) {
    // Never fail the webhook over a processing error — Meta retries a
    // non-2xx response, and a malformed/unexpected payload shape
    // shouldn't turn into a retry storm. Log and move on.
    console.error("[whatsapp webhook] failed to process payload:", err);
  }

  // Meta expects a fast 200 regardless of what was inside — this
  // acknowledges receipt, not that every event necessarily mapped to
  // an action.
  return NextResponse.json({ ok: true });
}

async function handleInboundMessage(
  admin: ReturnType<typeof createAdminClient>,
  message: Record<string, unknown>
) {
  // A tapped quick-reply button on a template arrives as type "button"
  // with the button's text/payload and `context.id` = the wamid of the
  // template message being replied to. (A reply to a non-template
  // interactive message would arrive as type "interactive" with a
  // `button_reply` object instead — handled the same way here in case
  // Sanatix ever sends ad-hoc interactive messages, not just templates.)
  const contextId = (message?.context as { id?: string } | undefined)?.id;
  if (!contextId) return; // not a reply to one of our messages — nothing to correlate

  let buttonText: string | undefined;
  if (message.type === "button") {
    buttonText = (message.button as { text?: string } | undefined)?.text;
  } else if (message.type === "interactive") {
    buttonText = (message.interactive as { button_reply?: { title?: string } } | undefined)
      ?.button_reply?.title;
  }
  if (!buttonText) return;

  const status = rsvpStatusFromButton(buttonText);
  if (!status) return;

  const { data, error } = await admin
    .rpc("apply_whatsapp_rsvp", { p_whatsapp_message_id: contextId, p_status: status })
    .maybeSingle();

  if (error) {
    console.error("[whatsapp webhook] apply_whatsapp_rsvp failed:", error.message);
    return;
  }
  if (!data) return; // no guest row has this message id — e.g. a stale/retried webhook
  const rsvp = data as { party_guest_id: string; party_id: string; guest_name: string; host_id: string; party_title: string };

  // Best-effort host notification, same pattern as the web RSVP route
  // (src/app/api/rsvp/[token]/route.ts) — never let this block or
  // fail the webhook's own ack.
  after(() => notifyHostOfWhatsAppRsvp(admin, rsvp, status).catch((err) =>
    console.error("[whatsapp webhook] notifyHostOfWhatsAppRsvp failed:", err)
  ));
}

// A delivery/read receipt: { id: "<wamid>", status: "sent"|"delivered"|
// "read"|"failed", ... }. Correlates on the same wamid already stored
// in party_guests.whatsapp_message_id (migration 040) — see migration
// 041 for the forward-only status transition this calls into.
async function handleStatusUpdate(
  admin: ReturnType<typeof createAdminClient>,
  status: Record<string, unknown>
) {
  const wamid = typeof status.id === "string" ? status.id : undefined;
  const newStatus = typeof status.status === "string" ? status.status : undefined;
  if (!wamid || !newStatus) return;
  if (!["sent", "delivered", "read", "failed"].includes(newStatus)) return; // e.g. "deleted" — nothing to capture

  const { error } = await admin.rpc("apply_whatsapp_status", {
    p_whatsapp_message_id: wamid,
    p_status: newStatus,
  });

  if (error) {
    console.error("[whatsapp webhook] apply_whatsapp_status failed:", error.message);
  }
}

async function notifyHostOfWhatsAppRsvp(
  admin: ReturnType<typeof createAdminClient>,
  rsvp: { guest_name: string; host_id: string; party_title: string },
  status: "yes" | "no" | "maybe"
) {
  const { data: tokens } = await admin
    .from("push_tokens")
    .select("expo_push_token")
    .eq("user_id", rsvp.host_id);
  if (!tokens || tokens.length === 0) return;

  const statusLabel = status === "yes" ? "is coming" : status === "no" ? "can't make it" : "might come";
  await sendExpoPushNotifications(
    tokens.map((t) => t.expo_push_token),
    "New RSVP",
    `${rsvp.guest_name} ${statusLabel} to ${rsvp.party_title} (via WhatsApp)`
  );
}
