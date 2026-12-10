/**
 * Snap Pixel — Snapchat's client-side website pixel for ad-campaign
 * measurement (ViewContent / StartCheckout / Purchase / SignUp), the same
 * kind of tag as Meta Pixel or a Google Ads conversion tag. This matters
 * specifically for Sanatix because Snapchat has very high reach in Saudi
 * Arabia and the wider GCC — if/when Snap Ads campaigns are run, this
 * pixel is what measures whether they actually drove bookings, and Snap
 * Ads' own campaign-optimization (e.g. "optimize for purchases") depends
 * on it reporting real conversions back.
 *
 * Status (Dec 2026): scaffolding only, inert until
 * NEXT_PUBLIC_SNAP_PIXEL_ID is set. Getting that id is a business step
 * outside this codebase — create a Snapchat Ads Manager account
 * (ads.snapchat.com), create a pixel there, copy its Pixel ID. No ad
 * spend or live campaign is required just to get the id and start
 * collecting data; this mirrors the same "ship the plumbing ahead of the
 * account" approach as @/lib/monetization/medianet and
 * @/lib/monetization/affiliate-tags.
 *
 * The base snaptr() loader below follows Snap's long-stable, publicly
 * documented pixel install snippet (structurally identical to Meta
 * Pixel's own loader, which this codebase has not needed to add
 * separately). This session's attempt to re-fetch Snap's install-pixel
 * doc page to double check exact current wording failed (the page
 * returned an empty shell, and the Marketing API docs host refused the
 * fetch via robots.txt) — so whoever first sets
 * NEXT_PUBLIC_SNAP_PIXEL_ID for real should do one quick side-by-side
 * check against Snap Ads Manager's own "install pixel" screen (it shows
 * the exact current snippet for your account) before relying on this in
 * a live campaign.
 *
 * Deliberately NOT implemented here, and why — each of these is a real
 * option worth coming back to, not quietly skipped:
 *   - Snap Conversions API (server-side event forwarding, more reliable
 *     than the client pixel alone, and the natural next step once the
 *     Lite payment webhook is the trusted source of truth for a
 *     confirmed sale): this session could not reach Snap's Marketing API
 *     docs to confirm the real endpoint/payload shape (blocked by
 *     robots.txt), and shipping a guessed request schema would silently
 *     fail once someone did set real credentials — worse than not having
 *     it at all. The client-side pixel below is the standard,
 *     lower-effort approach most sites ship first; add CAPI later, once
 *     the Marketing API docs can actually be read and the exact fields
 *     confirmed.
 *   - Snap Kit Creative Kit ("Share to Snapchat" with a pre-attached
 *     photo/sticker, e.g. for a party invite or event flyer): same
 *     reason — this session could not confirm the exact share mechanism
 *     or its parameters (the overview doc page loaded but didn't show
 *     the actual code sample, and the creative-kit-web GitHub repo fetch
 *     failed outright). What already exists today — Snapchat appearing
 *     as a target in the OS share sheet, see mobile/README.md and
 *     ShareButton.tsx / ShareEventCard.tsx — still works regardless and
 *     needed no change.
 *   - "Sign in with Snapchat" (Snap Kit Login Kit / OAuth): Supabase
 *     Auth's built-in social-login providers don't include Snapchat
 *     (confirmed against this codebase's GoogleButton.tsx being the only
 *     social login wired in, and Supabase's documented provider list).
 *     Adding it would mean hand-rolling a full OAuth2 flow via a custom
 *     Edge Function rather than flipping on a provider — a meaningfully
 *     bigger project than the "Sign in with X" phrase suggests, and not
 *     started blind here.
 *   - Snapchat Marketing API (programmatic ad-campaign creation/
 *     management): needs a live Snap Ads Manager account and ad spend to
 *     be useful at all — a business step, same category as the Lite
 *     payment gateway and the affiliate deals in
 *     @/lib/monetization/affiliate-tags.
 */

export const SNAP_PIXEL_ID = process.env.NEXT_PUBLIC_SNAP_PIXEL_ID;

/** Whether the site-wide Snap Pixel loader (layout.tsx) is configured. */
export const isSnapPixelConfigured = Boolean(SNAP_PIXEL_ID);

/**
 * Snap's standard event names (the ones its Ads Manager campaign
 * optimization and reporting understand out of the box, rather than a
 * freeform custom event name).
 */
export type SnapStandardEvent =
  | "PAGE_VIEW"
  | "VIEW_CONTENT"
  | "ADD_CART"
  | "START_CHECKOUT"
  | "PURCHASE"
  | "SIGN_UP";

declare global {
  interface Window {
    snaptr?: (...args: unknown[]) => void;
  }
}

/**
 * Fires a Snap Pixel standard event. Never throws, and is a silent no-op
 * when the pixel isn't configured yet or when called outside the browser
 * (SSR) — tracking must never be able to break the page it's called
 * from.
 */
export function trackSnapEvent(event: SnapStandardEvent, params?: Record<string, unknown>) {
  if (typeof window === "undefined" || !window.snaptr) return;
  try {
    window.snaptr("track", event, params);
  } catch {
    // Tracking must never break the page it's called from.
  }
}
