import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Lite (lite.sa) payment webhook. Verifies the request is genuinely from
 * Lite, then updates the matching booking's status/payment_ref.
 *
 * Signature scheme (confirmed against
 * https://docs.lite.sa/guides/create-webhook, Dec 10 2026):
 *   - Header `X-Lite-Signature` = HMAC-SHA256 of ONLY the `data` object
 *     (not the whole envelope), re-serialized as compact JSON (no
 *     spaces, UTF-8 — not escaped non-ASCII), hex-encoded, keyed with
 *     the webhook's own signing secret.
 *   - That signing secret is separate from LITE_API_KEY and isn't shown
 *     anywhere in Lite's fetchable docs — it's only surfaced in the
 *     dashboard when the webhook itself is created (Settings →
 *     Developers → Webhooks → Create webhook), the same "shown once"
 *     pattern as the API key. Set it as LITE_WEBHOOK_SECRET.
 *
 * This route 501s (same as before) until LITE_WEBHOOK_SECRET is set, so
 * a webhook arriving before that's configured fails loudly in Lite's
 * dashboard rather than silently 200'ing and dropping a real payment
 * event.
 *
 * Outcome, NOT the redirect the payer's browser lands on, is what
 * confirms a booking — Lite's own docs say the redirect isn't
 * authoritative. This is the only place `bookings.status` should ever
 * move away from 'pending' as a result of an actual payment.
 */

const EVENT_TO_BOOKING_STATUS: Record<string, "confirmed" | "refunded" | undefined> = {
  "payment.captured": "confirmed",
  "payment.refunded": "refunded",
  // payment.authorized / partially_captured / voided / failed: no booking
  // status change — stays 'pending' so the payer can retry checkout.
  // (booking_status has no 'failed' value; 'pending' already means "not
  // paid yet", which still describes a failed attempt correctly.)
};

function verifySignature(rawData: unknown, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;
  const compactJson = JSON.stringify(rawData);
  const expected = createHmac("sha256", secret).update(compactJson, "utf8").digest("hex");
  const expectedBuf = Buffer.from(expected, "hex");
  const givenBuf = Buffer.from(signatureHeader, "hex");
  if (expectedBuf.length !== givenBuf.length) return false;
  return timingSafeEqual(expectedBuf, givenBuf);
}

export async function POST(req: Request) {
  const webhookSecret = process.env.LITE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Lite webhook handling is not configured yet — LITE_WEBHOOK_SECRET is not set (create the webhook in Lite's dashboard first; it shows the signing secret once)." },
      { status: 501 }
    );
  }

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object" || !("data" in payload) || !("event" in payload)) {
    return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
  }

  const { event, data } = payload as { event: string; mode?: string; data: Record<string, unknown> };
  const signatureHeader = req.headers.get("x-lite-signature");

  if (!verifySignature(data, signatureHeader, webhookSecret)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const orderId = typeof data.orderId === "string" ? data.orderId : null;
  const paymentId = typeof data.id === "string" ? data.id : null;
  if (!orderId) {
    // Nothing to match against — acknowledge so Lite doesn't retry
    // forever over a payload we fundamentally can't act on.
    return NextResponse.json({ received: true, note: "no orderId in payload" });
  }

  const newStatus = EVENT_TO_BOOKING_STATUS[event];
  if (!newStatus) {
    // Known-but-not-actionable event (authorized/partially_captured/
    // voided/failed) — acknowledged, no booking change.
    return NextResponse.json({ received: true });
  }

  const supabase = createAdminClient();

  // Idempotency: if this exact payment was already applied, don't
  // reapply (Lite retries non-200 responses, and may also just resend).
  const { data: existing } = await supabase
    .from("bookings")
    .select("id, status, payment_ref")
    .eq("id", orderId)
    .maybeSingle();

  if (!existing) {
    // order.reference didn't match a booking — acknowledge anyway;
    // nothing more we can do with this event, and returning non-200
    // would just make Lite retry a lookup that will never succeed.
    return NextResponse.json({ received: true, note: "no matching booking" });
  }

  if (existing.payment_ref === paymentId && existing.status === newStatus) {
    return NextResponse.json({ received: true, note: "already applied" });
  }

  const { error } = await supabase
    .from("bookings")
    .update({ status: newStatus, payment_ref: paymentId })
    .eq("id", orderId);

  if (error) {
    // A genuine failure to persist — return 500 so Lite retries later
    // rather than silently losing this event.
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
