"use client";

import { useState } from "react";
import { Share2, Check, Link2 } from "lucide-react";

// The generic public invite link (migration 033's share_token): anyone
// who opens it sees the event details and can decide to RSVP, without
// needing to be pre-added as a named guest and without the door-staff
// code DoorPassCard's link asks for. This is meant to be the host's
// main "share this event" action -- DoorPassCard stays for handing off
// door duty specifically, a different and narrower purpose.
export default function ShareEventCard({
  shareUrl,
  partyTitle,
  isRTL,
}: {
  shareUrl: string;
  partyTitle: string;
  isRTL: boolean;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const text = isRTL
      ? `أنت مدعو إلى "${partyTitle}"! اضغط لرؤية التفاصيل وتأكيد حضورك`
      : `You're invited to "${partyTitle}"! Tap to see the details and RSVP`;

    if (navigator.share) {
      try {
        await navigator.share({ title: partyTitle, text, url: shareUrl });
        return;
      } catch {
        // cancelled — fall through to copy
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}: ${shareUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — nothing more we can do silently
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-black/5 p-5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Link2 size={16} className="text-brand-gold shrink-0" />
          <h2 className="font-bold text-brand-midnight">{isRTL ? "رابط مشاركة الحدث" : "Share event link"}</h2>
        </div>
        <p className="text-xs text-brand-ink/50 mt-1">
          {isRTL
            ? "أي شخص يفتحه يرى التفاصيل ويقرر إن كان سيحضر — لا يحتاج حساباً"
            : "Anyone who opens it can view details and decide to RSVP — no account needed"}
        </p>
      </div>
      <button
        type="button"
        onClick={share}
        className="shrink-0 flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-midnight text-white text-xs font-semibold hover:bg-brand-midnight/90 transition-colors"
      >
        {copied ? <Check size={14} className="text-emerald-400" /> : <Share2 size={14} />}
        {copied ? (isRTL ? "تم النسخ" : "Copied") : isRTL ? "مشاركة" : "Share"}
      </button>
    </div>
  );
}
