import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getPaymentProvider, PaymentProviderNotConfiguredError } from "@/lib/payments";
import { getAuthedClient } from "@/lib/supabase/apiAuth";
import { SITE_URL } from "@/lib/constants";

/**
 * Creates a Lite hosted-checkout session for one pending, non-free
 * booking and returns its redirect URL. The confirm page (client-side)
 * calls this, then sends the browser to the returned `redirectUrl` —
 * see src/app/[locale]/(main)/bookings/[id]/confirm/page.tsx.
 *
 * Only the booking's owner can start a checkout for it (RLS already
 * restricts the select below to rows the signed-in user owns — see
 * migration 013). A booking that's already confirmed/refunded, or a
 * free (total_amount = 0) booking that auto-confirms at creation (see
 * migration 036), has nothing to pay for and gets a 409 instead.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: bookingId } = await params;
  // Accepts either the web app's cookie session or the mobile app's
  // `Authorization: Bearer <access_token>` header — see apiAuth.ts.
  const { supabase, user } = await getAuthedClient(req);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: booking } = await supabase
    .from("bookings")
    .select("id, user_id, total_amount, currency, status")
    .eq("id", bookingId)
    .single();

  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  if (booking.user_id !== user.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (booking.status !== "pending") {
    return NextResponse.json({ error: `Booking is already ${booking.status} — nothing to pay for` }, { status: 409 });
  }
  if (booking.total_amount <= 0) {
    return NextResponse.json({ error: "This booking is free — it doesn't need a checkout session" }, { status: 409 });
  }

  const locale = req.headers.get("x-sanatix-locale") === "ar" ? "ar" : "en";

  try {
    const provider = getPaymentProvider();
    const result = await provider.createCharge({
      referenceId: booking.id,
      amount: booking.total_amount,
      currency: booking.currency,
      description: `Sanatix booking ${booking.id}`,
      // A fresh key per attempt: retrying checkout for the same booking
      // (e.g. after the first session expired) must be allowed to create
      // a new session, not get treated as a duplicate of the first.
      idempotencyKey: randomUUID(),
      customerEmail: user.email ?? undefined,
      customerId: user.id,
      successUrl: `${SITE_URL}/${locale}/bookings/${booking.id}/confirm`,
      failureUrl: `${SITE_URL}/${locale}/bookings/${booking.id}/confirm`,
    });
    return NextResponse.json({ redirectUrl: result.redirectUrl });
  } catch (err) {
    if (err instanceof PaymentProviderNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    const message = err instanceof Error ? err.message : "Payment provider error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
