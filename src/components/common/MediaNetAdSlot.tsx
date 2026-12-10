"use client";

import { useEffect } from "react";
import { isMediaNetConfigured } from "@/lib/monetization/medianet";

interface MediaNetAdQueue {
  push: (fn: () => void) => void;
}

// Set up once by the head-tag loader script in src/app/layout.tsx.
declare global {
  interface Window {
    _mNHandle?: { queue: MediaNetAdQueue };
    _mNDetails?: { loadTag: (adId: string, size: string, targetId: string) => void };
  }
}

interface MediaNetAdSlotProps {
  /** Ad unit id exactly as created in the Media.net dashboard — also used as this slot's DOM element id, matching Media.net's own ad-unit snippet. */
  adId: string;
  /** Ad unit size exactly as created in the dashboard, e.g. "728x90" or "300x250". */
  size: string;
  className?: string;
}

/**
 * One Media.net contextual ad placement (Media.net's "body tag", as
 * opposed to the site-wide "head tag" loaded once in src/app/layout.tsx
 * — see @/lib/monetization/medianet for both). Renders nothing when
 * Media.net isn't configured, so dropping this in anywhere is safe to
 * ship ahead of the account actually being approved.
 *
 * Relies on the layout.tsx loader having already run (it sets up
 * window._mNHandle before this can mount) — true on every page, since
 * that loader lives in the root layout's <head>.
 */
export default function MediaNetAdSlot({ adId, size, className }: MediaNetAdSlotProps) {
  useEffect(() => {
    if (!isMediaNetConfigured) return;
    try {
      window._mNHandle?.queue.push(() => {
        window._mNDetails?.loadTag(adId, size, adId);
      });
    } catch {
      // An ad network failing to load must never break the page around it.
    }
  }, [adId, size]);

  if (!isMediaNetConfigured) return null;

  return <div id={adId} className={className} />;
}
