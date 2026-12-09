"use client";

import { useState } from "react";
import { Check, X, HelpCircle } from "lucide-react";
import { useRouter } from "@/i18n/routing";

// The entry point for the generic public share link (migration 033):
// unlike RsvpForm (which already knows who the guest is, via their own
// personal rsvp_token), nobody has a guest row yet here -- this collects
// just enough (a name, optionally a phone) to create one, then hands the
// person off to the normal per-guest /rsvp/[token] page for anything
// after their first response (plus-ones, the custom question, QR code).
export default function ShareRsvpForm({
  shareToken,
  allowPlusOnes,
  customQuestion,
  isRTL,
}: {
  shareToken: string;
  allowPlusOnes: boolean;
  customQuestion: string | null;
  isRTL: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<"yes" | "no" | "maybe" | null>(null);
  const [guestCount, setGuestCount] = useState(1);
  const [customAnswer, setCustomAnswer] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const options: { key: "yes" | "no" | "maybe"; label: string; Icon: typeof Check; activeClass: string }[] = [
    {
      key: "yes",
      label: isRTL ? "سأحضر" : "I'll be there",
      Icon: Check,
      activeClass: "bg-emerald-500 text-white border-emerald-500",
    },
    {
      key: "maybe",
      label: isRTL ? "ربما" : "Maybe",
      Icon: HelpCircle,
      activeClass: "bg-amber-500 text-white border-amber-500",
    },
    {
      key: "no",
      label: isRTL ? "لا أستطيع" : "Can't make it",
      Icon: X,
      activeClass: "bg-rose-500 text-white border-rose-500",
    },
  ];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!status) {
      setErrorMsg(isRTL ? "اختر ردك أولاً" : "Pick a response first");
      return;
    }
    if (!name.trim()) {
      setErrorMsg(isRTL ? "اكتب اسمك" : "Enter your name");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/invite/${shareToken}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim() || undefined,
          status,
          guestCount: status === "yes" ? guestCount : undefined,
          customAnswer: customAnswer.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("failed");
      const { rsvpToken } = await res.json();
      // Remember this link already belongs to a guest, so a repeat visit
      // to the same share link can be redirected straight to their own
      // RSVP page instead of asking them to fill the form out again.
      try {
        window.localStorage.setItem(`sanatix:share:${shareToken}`, rsvpToken);
      } catch {
        // localStorage unavailable (private mode, etc.) -- not essential.
      }
      router.push(`/rsvp/${rsvpToken}`);
    } catch {
      setErrorMsg(isRTL ? "تعذر حفظ ردك، حاول مرة أخرى" : "Couldn't save your response — try again");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {options.map(({ key, label, Icon, activeClass }) => (
          <button
            key={key}
            type="button"
            disabled={submitting}
            onClick={() => setStatus(key)}
            className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3.5 text-sm font-semibold transition-colors disabled:opacity-60 ${
              status === key ? activeClass : "border-black/10 bg-white text-brand-midnight hover:bg-brand-sand"
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {status && (
        <div className="space-y-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isRTL ? "اسمك" : "Your name"}
            className="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-brand-midnight placeholder:text-brand-ink/35 focus:outline-none focus:border-brand-gold/50"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={isRTL ? "رقم الهاتف (اختياري)" : "Phone (optional)"}
            className="w-full rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-brand-midnight placeholder:text-brand-ink/35 focus:outline-none focus:border-brand-gold/50"
          />

          {status === "yes" && allowPlusOnes && (
            <div className="flex items-center justify-between rounded-2xl border border-black/10 bg-white px-5 py-3.5">
              <span className="text-sm text-brand-ink/70">
                {isRTL ? "عدد الحضور (بما فيك)" : "How many of you (incl. you)?"}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setGuestCount((c) => Math.max(1, c - 1))}
                  className="w-8 h-8 rounded-full border border-black/10 flex items-center justify-center text-brand-midnight hover:bg-brand-sand"
                >
                  −
                </button>
                <span className="w-6 text-center font-semibold text-brand-midnight">{guestCount}</span>
                <button
                  type="button"
                  onClick={() => setGuestCount((c) => Math.min(20, c + 1))}
                  className="w-8 h-8 rounded-full border border-black/10 flex items-center justify-center text-brand-midnight hover:bg-brand-sand"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {customQuestion && (status === "yes" || status === "maybe") && (
            <div className="rounded-2xl border border-black/10 bg-white px-5 py-4 space-y-2">
              <label className="text-sm text-brand-ink/70">{customQuestion}</label>
              <input
                type="text"
                value={customAnswer}
                onChange={(e) => setCustomAnswer(e.target.value)}
                placeholder={isRTL ? "إجابتك" : "Your answer"}
                className="w-full rounded-xl border border-black/10 px-3 py-2 text-sm text-brand-midnight placeholder:text-brand-ink/35 focus:outline-none focus:border-brand-gold/50"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-brand-midnight text-white text-sm font-semibold py-3 disabled:opacity-60 hover:bg-brand-midnight/90 transition-colors"
          >
            {submitting ? (isRTL ? "جارٍ الحفظ..." : "Saving...") : isRTL ? "إرسال الرد" : "Send response"}
          </button>
        </div>
      )}

      {errorMsg && <p className="text-center text-xs text-rose-600">{errorMsg}</p>}
    </form>
  );
}
