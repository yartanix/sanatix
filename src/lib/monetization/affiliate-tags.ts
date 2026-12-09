/**
 * Affiliate-link tagging for outbound "Get tickets" clicks — the
 * zero-friction monetization layer that needs no payment gateway, no
 * Google account, and no code changes once a deal exists: Sanatix doesn't
 * process the sale, the destination ticketing platform does, and pays a
 * referral commission on it.
 *
 * Status (Dec 2026): scaffolding only, inert until the matching env var is
 * set. No affiliate agreement has been signed with any of these platforms
 * yet — that's a business step (sign up for the partner's affiliate/referral
 * program, agree their terms, get an affiliate id) that has to happen
 * outside this codebase, by a human who can accept a partner's terms on
 * Sanatix's behalf. The `/admin/referrals` page already shows the outbound
 * click volume to use as the pitch when approaching a platform for that
 * deal.
 *
 * Once an id is configured, every "Get tickets" click already includes it:
 * nothing else needs to ship.
 *
 * IDs are plain URL query values, not secrets (they end up visible in the
 * destination URL anyway), so these are read from NEXT_PUBLIC_* env vars —
 * safe to use from a client component so the tag is applied synchronously,
 * before the browser navigates, rather than depending on a fire-and-forget
 * API response the navigation doesn't wait for.
 */

interface AffiliateProgram {
  /** Hostnames (without "www.") this program's tag applies to. */
  hosts: string[];
  /** Query param name the platform expects for its affiliate/referral id. */
  param: string;
  /** Env var holding the id Sanatix was issued by that platform. */
  envVar: string;
}

const PROGRAMS: AffiliateProgram[] = [
  {
    hosts: ["platinumlist.net", "platinumlist.com"],
    param: "ref",
    envVar: "NEXT_PUBLIC_PLATINUMLIST_AFFILIATE_ID",
  },
  {
    hosts: ["webook.com"],
    param: "affiliate",
    envVar: "NEXT_PUBLIC_WEBOOK_AFFILIATE_ID",
  },
];

function normalizeHost(hostname: string): string {
  return hostname.replace(/^www\./, "").toLowerCase();
}

/**
 * Returns `targetUrl` with the matching partner's affiliate id appended, or
 * `targetUrl` unchanged if the host isn't a known partner or that partner's
 * env var isn't set yet. Never throws: a malformed targetUrl is returned
 * as-is rather than breaking the user's navigation.
 */
export function applyAffiliateTag(targetUrl: string): string {
  let url: URL;
  try {
    url = new URL(targetUrl);
  } catch {
    return targetUrl;
  }

  const host = normalizeHost(url.hostname);
  const program = PROGRAMS.find((p) => p.hosts.includes(host));
  if (!program) return targetUrl;

  const affiliateId = process.env[program.envVar];
  if (!affiliateId) return targetUrl;

  url.searchParams.set(program.param, affiliateId);
  return url.toString();
}

/** True if `targetUrl` is a host we'd tag, regardless of whether the id is configured yet — used to decide whether to log `affiliate_tagged`-eligible analytics. */
export function isAffiliateEligible(targetUrl: string): boolean {
  try {
    const host = normalizeHost(new URL(targetUrl).hostname);
    return PROGRAMS.some((p) => p.hosts.includes(host));
  } catch {
    return false;
  }
}
