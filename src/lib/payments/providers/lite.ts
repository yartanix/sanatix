import {
  ChargeRequest,
  ChargeResult,
  PaymentCurrency,
  PaymentProvider,
  PaymentProviderNotConfiguredError,
  PayoutRequest,
  PayoutResult,
  RefundRequest,
  RefundResult,
} from "../types";

const LITE_API_BASE = "https://api.lite.sa";

/**
 * Lite (lite.sa) represents an amount as an integer in the currency's
 * smallest unit (e.g. 4999 = 49.99 SAR), not the decimal major-unit
 * numbers this app stores in `bookings.total_amount` — the exponent
 * (decimal places) varies by currency. Confirmed against
 * https://docs.lite.sa/guides/hosted-checkout-page ("49.99 SAR" example
 * sent as `"amount": 4999`), which also names KWD (3) and JPY (0) as the
 * currencies that differ from the common 2.
 */
const MINOR_UNIT_EXPONENT: Record<PaymentCurrency, number> = {
  SAR: 2,
  AED: 2,
  QAR: 2,
  BHD: 3,
  KWD: 3,
  OMR: 3,
  USD: 2,
};

function toMinorUnits(amount: number, currency: PaymentCurrency): number {
  const exponent = MINOR_UNIT_EXPONENT[currency];
  return Math.round(amount * 10 ** exponent);
}

interface LiteCheckoutSessionResponse {
  id: string;
  hosted_url: string;
  status: string;
  order_id: string;
  amount: number;
  currency: string;
  expires_on: string;
}

interface LiteErrorResponse {
  error?: string;
  reason?: string;
  message?: string;
}

/**
 * Lite (lite.sa), a SAMA-licensed KSA payment provider.
 *
 * createCharge() creates a Lite hosted checkout session and returns its
 * `hosted_url` as ChargeResult.redirectUrl — the caller (an API route)
 * redirects the payer there with HTTP 303, per Lite's docs. The actual
 * outcome (paid/failed/refunded) only ever arrives later via the
 * `payment.*` webhook (see src/app/api/payments/lite/webhook/route.ts) —
 * Lite's own docs are explicit that the redirect the payer lands back on
 * is NOT authoritative, so nothing here should treat "redirect happened"
 * as "payment succeeded".
 *
 * refund() and createPayout() remain unimplemented: Lite's publicly
 * fetchable docs describe these as existing (capture/void/refund
 * endpoints, a payouts/split-payments API) but didn't show their exact
 * request/response shape with enough confidence to implement blind —
 * unlike checkout-session creation and the webhook signature scheme,
 * which were cross-checked against Lite's API reference directly. Get a
 * refund wrong and a customer doesn't get their money back silently, so
 * these throw rather than guess; implement for real once confirmed
 * against https://docs.lite.sa's actual reference pages for those
 * endpoints (or Lite support) rather than inferring from the checkout
 * guide alone.
 */
export class LiteProvider implements PaymentProvider {
  readonly name = "lite";

  private readonly apiKey: string | undefined;

  constructor() {
    this.apiKey = process.env.LITE_API_KEY;
  }

  private requireConfigured(): string {
    if (!this.apiKey) {
      throw new PaymentProviderNotConfiguredError(
        this.name,
        "LITE_API_KEY is not set. A sandbox key (sk_sandbox_...) was created Dec 10 2026 in Lite's dashboard " +
          "(Settings → Developers → API Keys) — set it as a Vercel Secret env var named LITE_API_KEY."
      );
    }
    return this.apiKey;
  }

  async createCharge(req: ChargeRequest): Promise<ChargeResult> {
    const apiKey = this.requireConfigured();

    if (!req.successUrl || !req.failureUrl) {
      throw new Error("LiteProvider.createCharge: successUrl and failureUrl are required (Lite's checkout-sessions API rejects a request without https redirect_urls).");
    }

    if (!req.customerId || req.customerId.length < 3) {
      // Lite's CheckoutCustomer schema makes `id` required (min 3 chars)
      // the moment a `customer` object is sent at all — confirmed live
      // (a request without it failed with
      // VALIDATION/INVALID_FIELD_VALUE on customer.id). Fail fast with a
      // clear message instead of letting Lite's 400 surface instead.
      throw new Error("LiteProvider.createCharge: customerId is required (must be >= 3 chars) — Lite rejects a checkout session whose customer object has no id.");
    }

    const body = {
      amount: toMinorUnits(req.amount, req.currency),
      currency: req.currency,
      customer: {
        id: req.customerId,
        email: req.customerEmail,
        first_name: req.customerFirstName,
        last_name: req.customerLastName,
      },
      order: {
        reference: req.referenceId,
      },
      redirect_urls: {
        success: req.successUrl,
        failure: req.failureUrl,
      },
    };

    const response = await fetch(`${LITE_API_BASE}/checkout-sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        // Per https://docs.lite.sa/api-reference/hosted-checkout/create-a-checkout-session
        // this endpoint's idempotency header has no "x-" prefix — unlike
        // POST /payments, which uses "x-idempotency-key". Easy to mix up;
        // confirmed against the API reference specifically for this
        // reason.
        "idempotency-key": req.idempotencyKey,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const rawText = await response.text().catch(() => "");
      let errorBody: LiteErrorResponse | null = null;
      try {
        errorBody = rawText ? (JSON.parse(rawText) as LiteErrorResponse) : null;
      } catch {
        errorBody = null;
      }
      const detail = errorBody?.reason ?? errorBody?.error ?? errorBody?.message ?? `HTTP ${response.status}`;
      // Log the raw body server-side (visible in Vercel's runtime logs) so a
      // rejection we haven't seen the shape of before isn't swallowed down
      // to a bare "HTTP 400" — Lite's error envelope isn't fully documented,
      // so this is the fastest way to actually see why a request failed.
      console.error("Lite checkout-session creation failed", {
        status: response.status,
        rawBody: rawText,
        requestBody: body,
      });
      throw new Error(`Lite checkout-session creation failed: ${detail}`);
    }

    const session = (await response.json()) as LiteCheckoutSessionResponse;

    return {
      // Session creation only means "the payer can now go pay" — the
      // booking/contribution stays pending until the webhook confirms it.
      outcome: "pending",
      providerRef: session.id,
      redirectUrl: session.hosted_url,
    };
  }

  async refund(_req: RefundRequest): Promise<RefundResult> {
    this.requireConfigured();
    throw new Error(
      "LiteProvider.refund: not implemented — Lite's refund endpoint shape wasn't confirmed against their API reference (only summarized from an index page). Confirm against https://docs.lite.sa's actual refund reference page, or Lite support, before implementing."
    );
  }

  async createPayout(_req: PayoutRequest): Promise<PayoutResult> {
    this.requireConfigured();
    throw new Error(
      "LiteProvider.createPayout: not implemented — no current code path needs this (no payout UI exists yet), and Lite's payouts/split-payments API shape wasn't confirmed. Confirm against Lite's docs/support before implementing."
    );
  }
}
