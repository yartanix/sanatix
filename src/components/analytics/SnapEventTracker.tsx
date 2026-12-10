"use client";

import { useEffect, useRef } from "react";
import { trackSnapEvent, type SnapStandardEvent } from "@/lib/social/snap-pixel";

interface SnapEventTrackerProps {
  event: SnapStandardEvent;
  params?: Record<string, unknown>;
  /**
   * When set, this exact event only ever fires once per browser for this
   * key (e.g. a booking id for PURCHASE) — guards against double-counting
   * a sale if the confirmation page is reloaded or revisited later.
   */
  dedupeKey?: string;
}

/**
 * Fires one Snap Pixel standard event on mount, then never again for the
 * lifetime of this component instance. Renders nothing. Used from Server
 * Components (which can't call browser APIs directly) by dropping this
 * client component in wherever a conversion event should be reported —
 * see @/lib/social/snap-pixel for the full picture of what this does and
 * doesn't cover.
 */
export default function SnapEventTracker({ event, params, dedupeKey }: SnapEventTrackerProps) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;

    if (dedupeKey) {
      const storageKey = `snap_tracked_${event}_${dedupeKey}`;
      try {
        if (sessionStorage.getItem(storageKey)) return;
        sessionStorage.setItem(storageKey, "1");
      } catch {
        // Storage unavailable (private mode, etc.) — fire anyway; over-
        // counting a rare edge case beats silently under-reporting.
      }
    }

    trackSnapEvent(event, params);
    // Only ever run once per mount — params/dedupeKey are read once here,
    // not watched for later changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
