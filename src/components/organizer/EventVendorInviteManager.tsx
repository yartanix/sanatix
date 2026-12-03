"use client";

import { useState } from "react";
import { UserPlus, X, Search, Check, Ban, Clock, Loader2 } from "lucide-react";
import { VENDOR_CATEGORIES, VENDOR_CATEGORY_LABEL } from "@/lib/constants";
import type { Vendor } from "@/types";

export interface InvitationRow {
  id: string;
  vendor_id: string;
  category: string | null;
  message: string | null;
  status: "invited" | "offer_submitted" | "accepted" | "declined" | "withdrawn";
  offer_amount: number | null;
  offer_currency: string | null;
  offer_message: string | null;
  created_at: string;
  vendor: { name_ar: string; name_en: string; category: string } | null;
}

interface Props {
  eventId: string;
  defaultCategory: string;
  initialInvitations: InvitationRow[];
  isRTL: boolean;
}

const STATUS_STYLE: Record<InvitationRow["status"], { bg: string; fg: string; ar: string; en: string }> = {
  invited:         { bg: "#F5A62314", fg: "#8A5E12", ar: "بانتظار الرد", en: "Awaiting response" },
  offer_submitted: { bg: "#3B82F614", fg: "#2563EB", ar: "عرض مُقدَّم",   en: "Offer submitted" },
  accepted:        { bg: "#10B98114", fg: "#059669", ar: "مقبول",        en: "Accepted" },
  declined:        { bg: "#0000000D", fg: "#6B7280", ar: "مرفوض",        en: "Declined" },
  withdrawn:       { bg: "#0000000D", fg: "#6B7280", ar: "مسحوب",        en: "Withdrawn" },
};

/**
 * Organizer-side counterpart to the supplier app's new "Invitations" tab
 * (migration 030). Distinct from EventInviteManager, which invites Sanatix
 * *user attendees*, not vendors — this invites a specific vendor to submit
 * a priced offer for the event, and lets the organizer accept/decline once
 * one comes in.
 */
export default function EventVendorInviteManager({ eventId, defaultCategory, initialInvitations, isRTL }: Props) {
  const [invitations, setInvitations] = useState<InvitationRow[]>(initialInvitations);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [category, setCategory] = useState(defaultCategory);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Vendor[]>([]);
  const [searching, setSearching] = useState(false);
  const [inviting, setInviting] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const invitedVendorIds = new Set(invitations.map((i) => i.vendor_id));

  async function search() {
    setSearching(true);
    setError(null);
    const params = new URLSearchParams({ limit: "10" });
    if (category) params.set("category", category);
    if (query) params.set("q", query);
    const res = await fetch(`/api/vendors?${params.toString()}`);
    const data = await res.json().catch(() => ({ vendors: [] }));
    setResults((data.vendors ?? []) as Vendor[]);
    setSearching(false);
  }

  async function invite(vendor: Vendor) {
    setInviting(vendor.id);
    setError(null);
    const res = await fetch(`/api/organizer/events/${eventId}/vendor-invitations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vendorId: vendor.id, category }),
    });
    const data = await res.json().catch(() => ({}));
    setInviting(null);
    if (!res.ok) {
      setError(data.error ?? (isRTL ? "تعذّرت الدعوة" : "Couldn't send that invitation"));
      return;
    }
    setInvitations((prev) => [
      {
        id: data.id,
        vendor_id: vendor.id,
        category,
        message: null,
        status: "invited",
        offer_amount: null,
        offer_currency: null,
        offer_message: null,
        created_at: new Date().toISOString(),
        vendor: { name_ar: vendor.name_ar, name_en: vendor.name_en, category: vendor.category },
      },
      ...prev,
    ]);
  }

  async function decide(invitationId: string, decision: "accepted" | "declined") {
    setDeciding(invitationId);
    setError(null);
    const res = await fetch(`/api/organizer/events/${eventId}/vendor-invitations/${invitationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json().catch(() => ({}));
    setDeciding(null);
    if (!res.ok) {
      setError(data.error ?? (isRTL ? "تعذّر تحديث العرض" : "Couldn't update that offer"));
      return;
    }
    setInvitations((prev) => prev.map((i) => (i.id === invitationId ? { ...i, status: decision } : i)));
  }

  return (
    <div className="bg-white rounded-2xl border border-black/5 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-brand-midnight">{isRTL ? "دعوة موردين لتقديم عرض" : "Invite suppliers to bid"}</h2>
        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          className="flex items-center gap-1.5 text-xs font-semibold text-brand-midnight rounded-full px-3.5 py-2 bg-gradient-to-br from-brand-gold-light to-brand-gold hover:opacity-90 transition-opacity"
        >
          <UserPlus size={13} />
          {isRTL ? "ابحث عن مورد" : "Find a supplier"}
        </button>
      </div>

      {error && <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-2.5 text-sm text-red-700">{error}</div>}

      {pickerOpen && (
        <div className="bg-brand-warm-white rounded-2xl p-4 relative space-y-3">
          <button
            type="button"
            onClick={() => setPickerOpen(false)}
            className="absolute top-3 end-3 text-brand-ink/40 hover:text-brand-midnight p-1"
          >
            <X size={15} />
          </button>
          <div className="flex flex-wrap gap-2 pe-6">
            {VENDOR_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  category === c
                    ? "bg-brand-midnight text-white border-brand-midnight"
                    : "bg-white text-brand-ink/65 border-black/10 hover:border-brand-gold/50"
                }`}
              >
                {isRTL ? VENDOR_CATEGORY_LABEL[c]?.ar ?? c : VENDOR_CATEGORY_LABEL[c]?.en ?? c}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              placeholder={isRTL ? "اسم المورد..." : "Supplier name..."}
              className="flex-1 rounded-xl border border-black/10 px-3.5 py-2 text-sm"
            />
            <button
              type="button"
              onClick={search}
              disabled={searching}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-midnight text-white text-xs font-semibold disabled:opacity-50"
            >
              {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              {isRTL ? "بحث" : "Search"}
            </button>
          </div>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {results.map((v) => {
              const already = invitedVendorIds.has(v.id);
              return (
                <div key={v.id} className="flex items-center justify-between gap-3 bg-white rounded-xl px-3.5 py-2.5 border border-black/5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-brand-midnight truncate">{isRTL ? v.name_ar : v.name_en}</p>
                    <p className="text-xs text-brand-ink/40">{v.city} · {isRTL ? VENDOR_CATEGORY_LABEL[v.category]?.ar ?? v.category : VENDOR_CATEGORY_LABEL[v.category]?.en ?? v.category}</p>
                  </div>
                  <button
                    type="button"
                    disabled={already || inviting === v.id}
                    onClick={() => invite(v)}
                    className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full bg-brand-gold/15 text-[#8A5E12] disabled:opacity-40 hover:bg-brand-gold/25 transition-colors"
                  >
                    {already ? (isRTL ? "تمت الدعوة" : "Invited") : inviting === v.id ? "…" : isRTL ? "دعوة" : "Invite"}
                  </button>
                </div>
              );
            })}
            {results.length === 0 && !searching && (
              <p className="text-xs text-brand-ink/40 text-center py-4">{isRTL ? "اختر فئة أو ابحث لعرض الموردين" : "Pick a category or search to see suppliers"}</p>
            )}
          </div>
        </div>
      )}

      {invitations.length > 0 ? (
        <div className="space-y-2">
          {invitations.map((inv) => {
            const style = STATUS_STYLE[inv.status];
            const name = inv.vendor ? (isRTL ? inv.vendor.name_ar : inv.vendor.name_en) : "—";
            return (
              <div key={inv.id} className="rounded-xl border border-black/5 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-brand-midnight truncate">{name}</p>
                  <span
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0"
                    style={{ backgroundColor: style.bg, color: style.fg }}
                  >
                    {isRTL ? style.ar : style.en}
                  </span>
                </div>
                {inv.status === "offer_submitted" && inv.offer_amount != null && (
                  <div className="mt-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-brand-midnight">
                        {inv.offer_amount} {inv.offer_currency}
                      </p>
                      {inv.offer_message && <p className="text-xs text-brand-ink/50 mt-0.5">{inv.offer_message}</p>}
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={deciding === inv.id}
                        onClick={() => decide(inv.id, "accepted")}
                        className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-emerald-500 text-white disabled:opacity-50"
                      >
                        <Check size={12} /> {isRTL ? "قبول" : "Accept"}
                      </button>
                      <button
                        type="button"
                        disabled={deciding === inv.id}
                        onClick={() => decide(inv.id, "declined")}
                        className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-black/5 text-brand-ink/60 disabled:opacity-50"
                      >
                        <Ban size={12} /> {isRTL ? "رفض" : "Decline"}
                      </button>
                    </div>
                  </div>
                )}
                {inv.status === "invited" && (
                  <p className="mt-1.5 text-xs text-brand-ink/40 flex items-center gap-1">
                    <Clock size={11} /> {isRTL ? "في انتظار عرض المورد" : "Waiting for the supplier's offer"}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-brand-ink/40 text-center py-3">{isRTL ? "لم تتم دعوة أي مورد بعد" : "No suppliers invited yet"}</p>
      )}
    </div>
  );
}
