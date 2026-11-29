"use client";

import { useState } from "react";
import { Users, Copy, Check } from "lucide-react";

interface ReferralInviteCardProps {
  userId: string;
  referralCount: number;
  isRTL: boolean;
}

// Invite-a-friend growth loop (migration 028): the link is just
// `${origin}/register?ref=<user id>` — register/page.tsx reads `ref` and
// passes it through to signUp()'s options.data, and handle_new_user()
// validates + records it server-side. No reward/credit here (that's a
// monetization decision, out of scope today) — this card is purely the
// share surface + the "N friends joined" social-proof count.
export default function ReferralInviteCard({ userId, referralCount, isRTL }: ReferralInviteCardProps) {
  const [copied, setCopied] = useState(false);

  async function copyLink() {
    const link = `${window.location.origin}/register?ref=${userId}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable — nothing more we can do silently.
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-black/5 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-brand-gold/10 flex items-center justify-center shrink-0">
          <Users size={18} className="text-brand-gold" />
        </div>
        <div>
          <p className="font-medium text-brand-midnight text-sm">
            {isRTL ? "ادعُ أصدقاءك إلى سناتيكس" : "Invite friends to Sanatix"}
          </p>
          <p className="text-xs text-brand-ink/50 mt-1">
            {referralCount > 0
              ? isRTL
                ? `${referralCount} ${referralCount === 1 ? "صديق انضم" : "أصدقاء انضموا"} عبر رابطك`
                : `${referralCount} ${referralCount === 1 ? "friend has" : "friends have"} joined via your link`
              : isRTL
                ? "شارك رابطك الخاص ليكتشف أصدقاؤك سناتيكس"
                : "Share your personal link so friends can discover Sanatix"}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={copyLink}
        className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium bg-brand-midnight text-white hover:bg-brand-midnight/90 transition-colors shrink-0"
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? (isRTL ? "تم النسخ" : "Copied") : (isRTL ? "نسخ الرابط" : "Copy invite link")}
      </button>
    </div>
  );
}
