"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { Check, Loader2, Share2, MessageCircle, Copy, ArrowRight } from "lucide-react";
import PartyAiAssistant, { type AiPatch } from "./PartyAiAssistant";
import type { DraftGuest } from "./PartyGuestsStep";
import type { SelectedVendor } from "./PartySuppliersStep";
import { SITE_URL } from "@/lib/constants";
import type { PartyGuest } from "@/types";

export interface ReviewSummary {
  title: string;
  dateLabel: string;
  cityLabel: string;
  budgetLabel: string;
  needLabels: string[];
  venueLabel: string | null;
  locationLabel: string | null;
}

export interface ReviewPayload {
  title: string;
  startsAt: string;
  endsAt: string | null;
  locationName: string | null;
  locationAddress: string | null;
  lat: number | null;
  lng: number | null;
  notes: string;
}

// Step 6 — the last step. Nothing here touches the database until the
// organizer actually presses "Complete": this reuses the exact same
// POST /api/parties endpoint the standalone "New Party" form already
// uses, so a party created this way behaves identically (guest invites,
// RSVP links, door check-in — all of it already works).
//
// Once Complete succeeds, if any guests were picked in step 5 they're
// bulk-added the same way the party dashboard's GuestManager does, and
// the page switches to a share screen instead of navigating straight
// away — the organizer can hand each guest their invite over WhatsApp
// (a best-effort wa.me deep link) or any other app (the OS share sheet,
// same mechanism GuestManager already uses) before moving on.
export default function ReviewStep({
  isRTL,
  summary,
  payload,
  guests,
  inviteVendors,
  editHrefs,
  currentParams,
}: {
  isRTL: boolean;
  summary: ReviewSummary;
  payload: ReviewPayload;
  guests: DraftGuest[];
  inviteVendors: SelectedVendor[];
  editHrefs: { occasion: string; preferences: string; venue: string; suppliers: string; guests: string };
  // The full set of query params this review was built from — used to
  // apply an AI-proposed patch by re-navigating with a couple of keys
  // overridden, same mechanism every other step edit already uses.
  currentParams: Record<string, string>;
}) {
  const router = useRouter();
  const locale = useLocale();
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdGuests, setCreatedGuests] = useState<PartyGuest[] | null>(null);
  const [createdPartyId, setCreatedPartyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nativeShareSupported] = useState(() => typeof navigator !== "undefined" && !!navigator.share);

  async function complete() {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/parties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: payload.title,
          startsAt: payload.startsAt,
          endsAt: payload.endsAt ?? undefined,
          locationName: payload.locationName ?? undefined,
          locationAddress: payload.locationAddress ?? undefined,
          lat: payload.lat ?? undefined,
          lng: payload.lng ?? undefined,
          notes: payload.notes || undefined,
        }),
      });
      if (res.status === 401) {
        // `next` needs its own locale prefix and a plain navigation,
        // same convention the login page itself documents — the
        // locale-aware router would double-prefix it.
        const next = `/${locale}/plan-a-party?${window.location.search.replace(/^\?/, "")}`;
        window.location.assign(`/${locale}/login?next=${encodeURIComponent(next)}`);
        return;
      }
      if (!res.ok) throw new Error("failed");
      const { party } = await res.json();

      if (inviteVendors.length > 0) {
        // Best-effort, non-blocking: the party is already created either
        // way — a failed invite send shouldn't strand the organizer on
        // this screen. They can always invite more from the party page.
        fetch(`/api/parties/${party.id}/vendor-invitations`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vendors: inviteVendors }),
        }).catch(() => {});
      }

      if (guests.length === 0) {
        router.push(`/parties/${party.id}`);
        return;
      }

      // Bulk-add, exactly like GuestManager's addGuests — each row comes
      // back with its own rsvp_token, ready to share immediately.
      const guestRes = await fetch(`/api/parties/${party.id}/guests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ guests }),
      });
      if (guestRes.ok) {
        const { guests: newGuests } = await guestRes.json();
        setCreatedGuests(newGuests as PartyGuest[]);
        setCreatedPartyId(party.id);
      } else {
        // The party itself was created fine — guests just didn't save.
        // Don't strand the organizer on a failed-looking screen; send
        // them to the party page where GuestManager lets them retry.
        router.push(`/parties/${party.id}`);
      }
    } catch {
      setErrorMsg(isRTL ? "تعذر إكمال المناسبة، حاول مرة أخرى" : "Couldn't complete — try again");
      setSaving(false);
    }
  }

  function applyAiPatch(patch: AiPatch) {
    const params = new URLSearchParams(currentParams);
    if (patch.title) params.set("title", patch.title);
    if (patch.budget) params.set("budget", patch.budget);
    if (patch.addNeeds || patch.removeNeeds) {
      const needs = new Set((currentParams.needs ?? "").split(",").filter(Boolean));
      (patch.addNeeds ?? []).forEach((k) => needs.add(k));
      (patch.removeNeeds ?? []).forEach((k) => needs.delete(k));
      params.set("needs", Array.from(needs).join(","));
    }
    params.set("step", "review");
    router.push(`/plan-a-party?${params.toString()}`);
  }

  function rsvpUrl(token: string) {
    return `${SITE_URL}${locale === "en" ? "/en" : ""}/rsvp/${token}`;
  }

  function waLink(guest: PartyGuest): string | null {
    if (!guest.phone) return null;
    const digits = guest.phone.replace(/[^\d]/g, "");
    if (!digits) return null;
    const text = isRTL
      ? `مرحباً ${guest.name}، أنت مدعو إلى "${payload.title}"! أضف ردك هنا: ${rsvpUrl(guest.rsvp_token)}`
      : `Hi ${guest.name}, you're invited to "${payload.title}"! RSVP here: ${rsvpUrl(guest.rsvp_token)}`;
    return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  }

  async function shareOther(guest: PartyGuest) {
    const url = rsvpUrl(guest.rsvp_token);
    const text = isRTL
      ? `مرحباً ${guest.name}، أنت مدعو إلى "${payload.title}"!`
      : `Hi ${guest.name}, you're invited to "${payload.title}"!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: payload.title, text, url });
        return;
      } catch {
        // User cancelled — fall through to copy.
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopiedId(guest.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard unavailable — nothing more we can do silently.
    }
  }

  // ─── Share screen (after creation, only when there were guests) ────
  if (createdGuests && createdPartyId) {
    return (
      <div className="max-w-xl mx-auto">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Check size={16} />
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-brand-midnight">
            {isRTL ? "تم إنشاء المناسبة!" : "Event created!"}
          </h1>
        </div>
        <p className="text-sm text-brand-ink/55 mb-8">
          {isRTL ? "أرسل الدعوات الآن، أو لاحقاً من صفحة المناسبة" : "Send invites now, or later from the event page"}
        </p>

        <div className="space-y-2 mb-8">
          {createdGuests.map((guest) => {
            const wa = waLink(guest);
            return (
              <div key={guest.id} className="flex items-center justify-between gap-3 bg-white rounded-xl border border-black/5 px-4 py-3">
                <p className="text-sm font-semibold text-brand-midnight truncate">{guest.name}</p>
                <div className="shrink-0 flex items-center gap-1.5">
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full px-3 py-1.5 hover:bg-emerald-100 transition-colors"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => shareOther(guest)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-brand-ink/60 bg-black/5 rounded-full px-3 py-1.5 hover:bg-black/10 transition-colors"
                  >
                    {copiedId === guest.id ? <Check size={13} className="text-emerald-600" /> : nativeShareSupported ? <Share2 size={13} /> : <Copy size={13} />}
                    {isRTL ? "مشاركة" : "Share"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={() => router.push(`/parties/${createdPartyId}`)}
          className="w-full flex items-center justify-center gap-2 bg-gradient-to-br from-brand-gold-light to-brand-gold text-brand-midnight font-semibold py-3.5 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {isRTL ? "الذهاب إلى صفحة المناسبة" : "Go to my event page"}
          <ArrowRight size={14} className={isRTL ? "rotate-180" : ""} />
        </button>
      </div>
    );
  }

  // ─── Review + confirm screen ─────────────────────────────────────
  const row = (label: string, value: string, editHref: string) => (
    <div className="flex items-start justify-between gap-4 py-3 border-b border-black/5 last:border-0">
      <div>
        <p className="text-xs text-brand-ink/45 mb-0.5">{label}</p>
        <p className="text-sm font-medium text-brand-midnight">{value}</p>
      </div>
      <a href={editHref} className="text-xs text-brand-gold hover:underline whitespace-nowrap mt-0.5">
        {isRTL ? "تعديل" : "Edit"}
      </a>
    </div>
  );

  return (
    <div className="max-w-xl mx-auto">
      <h1 className="text-2xl font-bold tracking-tight text-brand-midnight mb-1">
        {isRTL ? "راجع التفاصيل" : "Review your details"}
      </h1>
      <p className="text-sm text-brand-ink/55 mb-8">
        {isRTL ? "تحقق من كل شيء قبل الإكمال" : "Check everything before you complete"}
      </p>

      <div className="bg-white rounded-2xl border border-black/5 px-5 mb-6">
        {row(isRTL ? "المناسبة" : "Occasion", `${summary.title} · ${summary.dateLabel}`, editHrefs.occasion)}
        {row(isRTL ? "التفاصيل" : "Preferences", `${summary.cityLabel} · ${summary.budgetLabel}`, editHrefs.preferences)}
        {summary.needLabels.length > 0 && row(isRTL ? "الاحتياجات" : "Needs", summary.needLabels.join(", "), editHrefs.suppliers)}
        {row(
          isRTL ? "دعوات الموردين" : "Supplier invitations",
          inviteVendors.length > 0
            ? isRTL
              ? `سيتم دعوة ${inviteVendors.length} مورد لتقديم عرض`
              : `${inviteVendors.length} supplier${inviteVendors.length === 1 ? "" : "s"} will be invited to bid`
            : isRTL
              ? "لم يتم اختيار أحد"
              : "None selected",
          editHrefs.suppliers
        )}
        {row(
          isRTL ? "القاعة أو الموقع" : "Venue or location",
          summary.venueLabel ?? summary.locationLabel ?? (isRTL ? "لم يُحدد" : "Not set"),
          editHrefs.venue
        )}
        {row(
          isRTL ? "الضيوف" : "Guests",
          guests.length > 0
            ? isRTL
              ? `${guests.length} مدعو`
              : `${guests.length} invited`
            : isRTL
              ? "لم تتم الإضافة بعد"
              : "None added yet",
          editHrefs.guests
        )}
      </div>

      <div className="mb-6">
        <PartyAiAssistant
          isRTL={isRTL}
          draft={{
            title: summary.title,
            startsAtLabel: summary.dateLabel,
            city: summary.cityLabel,
            budget: currentParams.budget,
            needs: (currentParams.needs ?? "").split(",").filter(Boolean),
            venueLabel: summary.venueLabel ?? summary.locationLabel ?? undefined,
            guestCount: guests.length,
          }}
          onApplyPatch={applyAiPatch}
        />
      </div>

      {errorMsg && <p className="text-sm text-rose-600 mb-4">{errorMsg}</p>}

      <button
        onClick={complete}
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 bg-gradient-to-br from-brand-gold-light to-brand-gold text-brand-midnight font-semibold py-3.5 rounded-xl text-sm hover:opacity-90 transition-opacity disabled:opacity-60"
      >
        {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
        {saving ? (isRTL ? "جارٍ الإكمال..." : "Completing...") : isRTL ? "إكمال" : "Complete"}
      </button>
      <p className="text-xs text-center text-brand-ink/40 mt-3">
        {isRTL ? "سجّل الدخول إذا طُلب منك ذلك، ثم يمكنك مشاركة الدعوات" : "You'll be asked to sign in if needed, then you can share invites"}
      </p>
    </div>
  );
}
