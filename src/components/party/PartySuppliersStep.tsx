import { Link } from "@/i18n/routing";
import { ArrowRight } from "lucide-react";
import VendorCard from "@/components/vendors/VendorCard";
import { needLabel, type PartyNeed } from "@/lib/party-planner";
import type { Vendor } from "@/types";

// Step 4 of the journey — a dedicated, browsable "here are suppliers for
// what you picked" page, split out from the old combined venue+vendors
// step so it can carry its own "add another category" and "skip"
// affordances. Pure navigation (no local component state needed): every
// control here is a link that re-navigates with an updated `needs`
// param, so adding a category is just a normal page load with one more
// vendor section fetched server-side — same architecture the rest of
// this wizard already uses.
export default function PartySuppliersStep({
  isRTL,
  locale,
  t,
  city,
  vendorResults,
  addableNeeds,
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
  // href for adding/removing one category from `needs` (current state untouched otherwise).
  buildHref: (needs: string[]) => string;
  continueHref: string;
}) {
  const currentKeys = vendorResults.map((v) => v.need?.key).filter((k): k is string => Boolean(k));

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-brand-midnight mb-2">
          {isRTL ? `موردون مقترحون في ${city}` : `Suggested suppliers in ${city}`}
        </h1>
        <p className="text-sm text-brand-ink/55">
          {isRTL
            ? "بناءً على ما اخترته — يمكنك إضافة فئات أخرى أو تخطي هذه الخطوة"
            : "Based on what you picked — add more categories, or skip this step for now"}
        </p>
      </div>

      {vendorResults.length === 0 ? (
        <div className="bg-white rounded-2xl border border-black/5 p-8 text-center text-sm text-brand-ink/50 mb-8">
          {isRTL ? "لم تختر أي فئة موردين بعد — أضف واحدة أدناه، أو تخطَّ هذه الخطوة" : "No supplier categories picked yet — add one below, or skip this step"}
        </div>
      ) : (
        vendorResults.map(({ category, need, vendors }) => (
          <section key={category} className="mb-10">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-medium text-brand-midnight">{need ? needLabel(need.key, isRTL) : category}</h2>
              <Link
                href={buildHref(currentKeys.filter((k) => k !== category))}
                className="text-xs text-brand-ink/40 hover:text-rose-600"
              >
                {isRTL ? "إزالة" : "Remove"}
              </Link>
            </div>
            {vendors.length === 0 ? (
              <div className="bg-white rounded-2xl border border-black/5 p-8 text-center text-sm text-brand-ink/50">
                {isRTL ? `لا يوجد موردون في هذه الفئة في ${city} بعد` : `No vendors in this category in ${city} yet`}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {vendors.map((v) => (
                  <VendorCard key={v.id} vendor={v} locale={locale} t={t} />
                ))}
              </div>
            )}
          </section>
        ))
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

      <div className="flex flex-col sm:flex-row gap-3">
        <Link
          href={continueHref}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-br from-brand-gold-light to-brand-gold text-brand-midnight font-semibold py-3 px-8 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {isRTL ? "متابعة إلى الضيوف" : "Continue to guests"}
          <ArrowRight size={14} className={isRTL ? "rotate-180" : ""} />
        </Link>
        <Link
          href={continueHref}
          className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-brand-ink/50 hover:text-brand-gold py-3 px-4"
        >
          {isRTL ? "تخطَّ هذه الخطوة" : "Skip for now"}
        </Link>
      </div>
    </div>
  );
}
