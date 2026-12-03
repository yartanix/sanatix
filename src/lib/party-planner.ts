// Curated options for the "organize an event" wizard. Kept separate from
// src/lib/constants.ts because these are UI selections specific to this one
// flow, not a general taxonomy used elsewhere (unlike EVENT_CATEGORIES /
// VENDOR_CATEGORIES, which this file maps into).
//
// Nov 2026: the wizard no longer asks "how old is your child?" — not
// every event organized here is a kids' birthday (the homepage reshape
// the same month made that explicit site-wide), and forcing an age
// question on, say, a conference or a wedding read as broken. Age-based
// options (AGE_RANGES) were removed rather than kept-but-unused.

export interface BudgetLevel {
  key: string;
  en: string;
  ar: string;
}

export const BUDGET_LEVELS: BudgetLevel[] = [
  { key: "budget",  en: "Budget-friendly", ar: "اقتصادية" },
  { key: "mid",     en: "Mid-range",       ar: "متوسطة" },
  { key: "premium", en: "Premium",         ar: "فاخرة" },
];

// `key: null` is the one pseudo-need ("venue") that isn't a vendor category —
// it drives the venues query in the results page instead.
export interface PartyNeed {
  key: string;
  vendorCategory: string | null;
  en: string;
  ar: string;
}

export const PARTY_NEEDS: PartyNeed[] = [
  { key: "venue",              vendorCategory: null,                 en: "Party Venue / Play Center", ar: "قاعة حفلات / مركز ألعاب" },
  { key: "kids-entertainment", vendorCategory: "kids-entertainment", en: "Entertainer / Magician",     ar: "مرفه / ساحر" },
  { key: "bounce-houses",      vendorCategory: "bounce-houses",      en: "Bounce House",               ar: "ألعاب نفخ" },
  { key: "cakes-desserts",     vendorCategory: "cakes-desserts",     en: "Cake & Desserts",             ar: "كيك وحلويات" },
  { key: "catering",           vendorCategory: "catering",           en: "Catering",                    ar: "ضيافة" },
  { key: "decoration",         vendorCategory: "decoration",         en: "Decorations",                 ar: "ديكور" },
  { key: "photography",        vendorCategory: "photography",        en: "Photography",                 ar: "تصوير" },
];

export function budgetLabel(key: string, isRTL: boolean): string {
  const b = BUDGET_LEVELS.find((x) => x.key === key);
  return b ? (isRTL ? b.ar : b.en) : key;
}

export function needLabel(key: string, isRTL: boolean): string {
  const n = PARTY_NEEDS.find((x) => x.key === key);
  return n ? (isRTL ? n.ar : n.en) : key;
}
