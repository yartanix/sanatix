/**
 * Provider-agnostic payment abstraction.
 *
 * Status (Dec 2026): Lite (lite.sa) sandbox access is live — a sandbox
 * API key (LITE_API_KEY, `sk_sandbox_...`) now exists and
 * providers/lite.ts's createCharge() makes a real call to Lite's hosted
 * checkout-session API (https://docs.lite.sa/guides/hosted-checkout-page).
 * refund()/createPayout() are still stubs: Lite's docs didn't show their
 * exact endpoint/field shape with enough confidence to implement without
 * guessing, and a wrong refund call is a real-money-safety issue, not
 * something to guess at the way the AdSense script bug got guessed wrong
 * once already this project — see those methods' comments.
 *
 * One more manual step still blocks an actual end-to-end test payment:
 * the sandbox account has no payment connector yet (Routing → Connectors
 * is empty; Lite's dashboard only offers CyberSource/MPGS, both of which
 * need either real gateway test credentials or an email to
 * support@lite.sa asking for one to be provisioned). Checkout *session
 * creation* (this file) doesn't need that — only actually completing a
 * card payment against the hosted checkout page does.
 *
 * Deliberately NOT included here: a payment-provider-specific concept of
 * "card", "wallet", etc. Everything is expressed in terms of the three
 * operations Sanatix actually needs (charge, refund, payout), so swapping
 * providers later doesn't require touching call sites.
 */

export type PaymentCurrency = "SAR" | "AED" | "QAR" | "BHD" | "KWD" | "OMR" | "USD";

/** Mirrors `bookings.status` / `campaign` fulfillment semantics, not provider-specific jargon. */
export type PaymentOutcome = "succeeded" | "failed" | "pending";

export interface ChargeRequest {
  /** `bookings.id` or `contributions.id` — stored back as part of `payment_ref` so a charge is traceable to one row. */
  referenceId: string;
  /** Smallest currency unit is NOT assumed — amount is a decimal major-unit number, matching `bookings.total_amount` / `contributions.amount` in the DB today. */
  amount: number;
  currency: PaymentCurrency;
  /** Free-form description shown on the provider's dashboard / the payer's statement, e.g. "Sanatix booking SNX-ABC123". */
  description: string;
  /** For idempotency: calling createCharge twice with the same key must not double-charge. */
  idempotencyKey: string;
  /** Needed by hosted-checkout providers (Lite) — optional since not every provider requires it. */
  customerEmail?: string;
  customerFirstName?: string;
  customerLastName?: string;
  /**
   * Merchant-assigned customer identifier. Required by LiteProvider
   * specifically whenever a `customer` object is sent at all: Lite's
   * `CheckoutCustomer` schema makes `id` required (min 3, max 36 chars)
   * the moment any customer field (e.g. email) is included — confirmed
   * against https://docs.lite.sa/api-reference/hosted-checkout/create-a-checkout-session
   * after a live request without it failed with
   * `VALIDATION/INVALID_FIELD_VALUE` on `customer.id`. Pass the app's own
   * user id (a UUID — comfortably within 3–36 chars); Lite does not
   * require this to come from a separate customer-creation call.
   */
  customerId?: string;
  /** Where the payer lands after paying/cancelling, for providers with a hosted/redirect flow. Required by LiteProvider specifically. */
  successUrl?: string;
  failureUrl?: string;
}

export interface ChargeResult {
  outcome: PaymentOutcome;
  /** Provider's own charge/transaction id — this is what gets written into `bookings.payment_ref` / `contributions.payment_ref`. */
  providerRef: string;
  /** Present when outcome is "pending" and the payer must be redirected to complete payment (3DS, provider-hosted checkout, etc). */
  redirectUrl?: string;
  failureReason?: string;
}

export interface RefundRequest {
  /** The providerRef from the original ChargeResult, i.e. the value already stored in `payment_ref`. */
  providerRef: string;
  /** Omit for a full refund. */
  amount?: number;
  reason?: string;
}

export interface RefundResult {
  outcome: PaymentOutcome;
  providerRefundRef: string;
  failureReason?: string;
}

export interface PayoutRequest {
  /** `vendors.id` or `venues.id` — whichever party is being paid out. */
  recipientId: string;
  amount: number;
  currency: PaymentCurrency;
  description: string;
  idempotencyKey: string;
}

export interface PayoutResult {
  outcome: PaymentOutcome;
  providerRef: string;
  failureReason?: string;
}

export interface PaymentProvider {
  readonly name: string;
  createCharge(req: ChargeRequest): Promise<ChargeResult>;
  refund(req: RefundRequest): Promise<RefundResult>;
  /** Vendor/venue payouts — named in the Lite outreach but not used by any current code path (no payout UI/flow exists yet). Included so the interface doesn't need a breaking change once one does. */
  createPayout(req: PayoutRequest): Promise<PayoutResult>;
}

/** Thrown by a provider stub when credentials/configuration aren't available yet — distinguishes "not configured" from a real provider-side failure so callers (and error tracking) don't confuse the two. */
export class PaymentProviderNotConfiguredError extends Error {
  constructor(providerName: string, detail: string) {
    super(`${providerName} payment provider is not configured: ${detail}`);
    this.name = "PaymentProviderNotConfiguredError";
  }
}
