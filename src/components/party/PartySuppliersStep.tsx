"use client";

import { useMemo, useState } from "react";
import { Link } from "@/i18n/routing";
import { useRouter } from "@/i18n/routing";
import { ArrowRight, Check } from "lucide-react";
import VendorCard from "@/components/vendors/VendorCard";
import { needLabel, type PartyNeed } from "@/lib/party-planner";
import type { Vendor } from "@/types";

export interface SelectedVendor {
  vendorId: string;
  category: string;
}

// Step 4 of the journey — browse suppliers by category, and now also
// pick one or more to actually invite to bid: a checkbox per vendor card
// plus a "select all in this category" toggle. Nothing is sent to a
// vendor here — the selection just rides along in the `invite` URL param
// (same mechanism every other step's answer uses) until the party is
// actually created at Review, which is when the real invitations go out
// (POST /api/parties/[id]/vendor-invitations).
export default function PartySuppliersStep({
  isRTL,
  locale,
  t,
  city,
  vendorResults,
  addableNeeds,
  initialSelection,
  buildHref,
  continueHref,
}: {
  isRTL: boolean;
  locale: string;
  t: (key: string) => string;
  city: string;
  vendorResults: { category: string; need: PartyNeed | undefined; vendors: Vendor[] }[];
  // Categories the organizer hasn't picked yet — offered as "add more".
  addableNeeds: PartyNeed[];
  initialSelection: SelectedVendor[];
  // href for adding/removing one category from `needs` (current state untouched otherwise).
  buildHref: (needs: string[]) => string;
  // Builds the next-step href given the current vendor selection.
  continueHref: (selection: SelectedVendor[]) => string;
}) {
  const router = useRouter();
  const currentKeys = vendorResults.map((v) => v.need?.key).filter((k): k is string => Boolean(k));
  const [selected, setSelected] = useState<Map<string, string>>(
    () => new Map(initialSelection.map((s) => [s.vendorId, s.category]))
  );

  const selectionList = useMemo(
    () => Array.from(selected.entries()).map(([vendorId, category]) => ({ vendorId, category })),
    [selected]
  );

  function toggleVendor(vendorId: string, category: string) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(vendorId)) next.delete(vendorId);
      else next.set(vendorId, category);
      return next;
    });
  }

  function toggleAllInCategory(category: string, vendors: Vendor[]) {
    setSelected((prev) => {
      const next = new Map(prev);
      const allSelected = vendors.length > 0 && vendors.every((v) => next.has(v.id));
      if (allSelected) {
        vendors.forEach((v) => next.delete(v.id));
      } else {
        vendors.forEach((v) => next.set(v.id, category));
      }
      return next;
    });
  }

  function goContinue() {
    router.push(continueHref(selectionList));
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-brand-midnight mb-2">
          {isRTL ? `موردون مقترحون في ${city}` : `Suggested suppliers in ${city}`}
        </h1>
        <p className="text-sm text-brand-ink/55">
          {isRTL
            ? "اختر مورداً أو أكثر لإرسال دعوة لتقديم عرض — أو تخطَّ هذه الخطوة"
            : "Select one or more to invite to bid — add more categories, or skip this step for now"}
        </p>
      </div>

      {vendorResults.length === 0 ? (
        <div className="bg-white rounded-2xl border border-black/5 p-8 text-center text-sm text-brand-ink/50 mb-8">
          {isRTL ? "لم تختر أي فئة موردين بعد — أضف واحدة أدناه، أو تخطَّ هذه الخطوة" : "No supplier categories picked yet — add one below, or skip this step"}
        </div>
      ) : (
        vendorResults.map(({ category, need, vendors }) => {
          const allSelected = vendors.length > 0 && vendors.every((v) => selected.has(v.id));
          return (
            <section key={category} className="mb-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-medium text-brand-midnight">{need ? needLabel(need.key, isRTL) : category}</h2>
                <div className="flex items-center gap-4">
                  {vendors.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleAllInCategory(category, vendors)}
                      className="text-xs font-semibold text-brand-gold hover:underline"
                    >
                      {allSelected ? (isRTL ? "إلغاء تحديد الكل" : "Deselect all") : (isRTL ? "تحديد الكل" : "Select all")}
                    </button>
                  )}
                  <Link
                    href={buildHref(currentKeys.filter((k) => k !== category))}
                    className="text-xs text-brand-ink/40 hover:text-rose-600"
                  >
                    {isRTL ? "إزالة" : "Remove"}
                  </Link>
                </div>
              </div>
              {vendors.length === 0 ? (
                <div className="bg-white rounded-2xl border border-black/5 p-8 text-center text-sm text-brand-ink/50">
                  {isRTL ? `لا يوجد موردون في هذه الفئة في ${city} بعد` : `No vendors in this category in ${city} yet`}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {vendors.map((v) => {
                    const isSelected = selected.has(v.id);
                    return (
                      <div key={v.id} className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            toggleVendor(v.id, category);
                          }}
                          aria-pressed={isSelected}
                          aria-label={isRTL ? "اختيار هذا المورد" : "Select this supplier"}
                          className={`absolute top-3 z-10 w-6 h-6 rounded-md border flex items-center justify-center transition-colors ${
                            isRTL ? "left-3" : "right-3"
                          } ${
                            isSelected
                              ? "bg-brand-gold border-brand-gold text-brand-midnight"
                              : "bg-white/90 border-black/15 text-transparent hover:border-brand-gold"
                          }`}
                        >
                          <Check size={14} />
                        </button>
                        <VendorCard vendor={v} locale={locale} t={t} />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })
      )}

      {addableNeeds.length > 0 && (
        <div className="mb-10">
          <p className="text-xs font-semibold text-brand-ink/45 mb-3">{isRTL ? "أضف فئة أخرى" : "Add another category"}</p>
          <div className="flex flex-wrap gap-2">
            {addableNeeds.map((n) => (
              <Link
                key={n.key}
                href={buildHref([...currentKeys, n.key])}
                className="px-4 py-2 rounded-full text-sm font-medium border border-dashed border-brand-gold/40 text-brand-gold hover:bg-brand-sand transition-colors"
              >
                + {needLabel(n.key, isRTL)}
              </Link>
            ))}
          </div>
        </div>
      )}

      {selectionList.length > 0 && (
        <p className="text-xs text-brand-ink/50 mb-3">
          {isRTL
            ? `تم اختيار ${selectionList.length} مورد — ستُرسل الدعوات عند إكمال المناسبة`
            : `${selectionList.length} supplier${selectionList.length === 1 ? "" : "s"} selected — invitations are sent when you complete the event`}
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={goContinue}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-br from-brand-gold-light to-brand-gold text-brand-midnight font-semibold py-3 px-8 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {isRTL ? "متابعة إلى الضيوف" : "Continue to guests"}
          <ArrowRight size={14} className={isRTL ? "rotate-180" : ""} />
        </button>
        <button
          type="button"
          onClick={() => router.push(continueHref([]))}
          className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-brand-ink/50 hover:text-brand-gold py-3 px-4"
        >
          {isRTL ? "تخطَّ هذه الخطوة" : "Skip for now"}
        </button>
      </div>
    </div>
  );
}
