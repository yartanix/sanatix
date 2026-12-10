/**
 * Media.net (Yahoo/Bing's contextual ad network) configuration.
 *
 * Media.net's own ad code is two separate pieces, confirmed against their
 * publisher docs:
 *   - A "head tag": one site-wide loader, the same on every ad unit. It
 *     sets up `window._mNHandle`/`medianet_versionId`, then loads
 *     `contextual.media.net/dmedianet.js?cid=...`. This lives once in
 *     src/app/layout.tsx, same place as the AdSense loader.
 *   - A "body tag" per ad unit: a `<div id="...">` placed exactly where
 *     that ad should appear, plus a small script that pushes a
 *     `window._mNDetails.loadTag(...)` call onto the head tag's queue.
 *     This is MediaNetAdSlot.tsx — drop one in per placement.
 *
 * Unlike AdSense, Media.net's site review is a manual approval (days, not
 * an automated HTML-source scan), and the CID/version id/ad-unit ids only
 * exist once that site is approved in their dashboard — there's no way
 * to know them ahead of time. All three env vars below are optional and
 * every file in this module is inert when they're unset, so this is safe
 * to ship ahead of actually having a Media.net account: nothing renders,
 * nothing calls out to contextual.media.net, until real values are set.
 */
export const MEDIANET_CID = process.env.NEXT_PUBLIC_MEDIANET_CID;
export const MEDIANET_VERSION_ID = process.env.NEXT_PUBLIC_MEDIANET_VERSION_ID;

/** Whether the site-wide Media.net loader (layout.tsx) is configured. */
export const isMediaNetConfigured = Boolean(MEDIANET_CID && MEDIANET_VERSION_ID);

/**
 * The homepage banner placement's ad-unit id, from Media.net's dashboard
 * (create this ad unit there first — see APPLY doc). Kept separate from
 * isMediaNetConfigured so adding more placements later never needs
 * another code change beyond a new env var + <MediaNetAdSlot>.
 */
export const MEDIANET_HOME_BANNER_AD_ID = process.env.NEXT_PUBLIC_MEDIANET_HOME_BANNER_AD_ID;
