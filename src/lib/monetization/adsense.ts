/**
 * Google AdSense configuration.
 *
 * One env var, two separate places it's consumed:
 *   - src/app/layout.tsx: emits the literal <script> tag Google's site
 *     ownership verification scans the HTML source for.
 *   - src/app/ads.txt/route.ts: emits the "google.com, pub-..., DIRECT,
 *     f08c47fec0942fa0" line AdSense separately requires before it will
 *     actually serve ads (ownership verification and ads.txt are two
 *     independent checks in AdSense's own dashboard).
 *
 * Both are inert (render/emit nothing) when this is unset, so shipping
 * this file ahead of the AdSense account actually existing is safe.
 *
 * Set to the full "ca-pub-XXXXXXXXXXXXXXXX" form for the <script> tag's
 * ?client= query param (what AdSense's own "code snippet" step shows),
 * but ads.txt wants the "pub-XXXXXXXXXXXXXXXX" form without the "ca-"
 * prefix — PUBLISHER_ID_FOR_ADS_TXT below strips it so one env var
 * serves both without ever needing the id entered twice.
 */
export const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID;

export const ADSENSE_PUBLISHER_ID = ADSENSE_CLIENT_ID?.replace(/^ca-/, "");
