import { NextResponse } from "next/server";
import { ADSENSE_PUBLISHER_ID } from "@/lib/monetization/adsense";
import { MEDIANET_CID } from "@/lib/monetization/medianet";

/**
 * ads.txt (Authorized Digital Sellers) — required by AdSense before it
 * will actually serve ads, separate from (and in addition to) the site
 * ownership verification done by the AdSense <script> tag in layout.tsx.
 * Google's AdSense dashboard flags sanatix.net's ads.txt status as
 * "Not found" until this file exists at the site root with exactly this
 * line (format is fixed by the IAB ads.txt spec, not AdSense-specific):
 *
 *   google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0
 *
 * The trailing id (f08c47fec0942fa0) is Google's own fixed certification
 * authority id for AdSense/Ad Manager, the same for every publisher —
 * not something specific to this account.
 *
 * Media.net also publishes an ads.txt line for its publishers once an
 * account is approved and configured (medianet.com, CID, DIRECT); added
 * here too, inert (no line emitted) until NEXT_PUBLIC_MEDIANET_CID is
 * set, same gating as the rest of the Media.net integration.
 *
 * Served as a route handler (not a public/ file — this repo has no
 * public/ directory) so it's inert by default: with no publisher id set,
 * this returns an empty file rather than a broken ads.txt, safe to ship
 * ahead of either account existing. The i18n middleware's matcher already
 * excludes any path with a dot in it (see src/middleware.ts), so this
 * isn't rewritten to /en/ads.txt the way a plain page route would be —
 * same reason robots.ts/sitemap.ts work.
 */
export async function GET() {
  const lines: string[] = [];

  if (ADSENSE_PUBLISHER_ID) {
    lines.push(`google.com, ${ADSENSE_PUBLISHER_ID}, DIRECT, f08c47fec0942fa0`);
  }

  if (MEDIANET_CID) {
    lines.push(`medianet.com, ${MEDIANET_CID}, DIRECT`);
  }

  return new NextResponse(lines.join("\n") + (lines.length ? "\n" : ""), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      // Google's crawler re-checks ads.txt periodically; no need to ever
      // cache a stale copy at the edge.
      "Cache-Control": "public, max-age=3600",
    },
  });
}
