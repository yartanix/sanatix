// Mirrors the web app's EVENT_CATEGORIES / EVENT_CATEGORY_LABEL
// (src/lib/constants.ts) — kept as a separate copy since this is a
// standalone Expo project, not sharing a build pipeline with the
// Next.js app. Keep this list and its order in sync with the web one
// by hand when either changes.
export const EVENT_CATEGORIES = [
  "entertainment", "kids_party", "family", "wedding",
  "exhibition", "sports", "community", "corporate", "conference",
] as const;

export const EVENT_CATEGORY_LABEL: Record<string, { ar: string; en: string }> = {
  kids_party: { ar: "حفلات أطفال", en: "Kids' Parties" },
  family: { ar: "عائلية", en: "Family Events" },
  wedding: { ar: "أعراس", en: "Weddings" },
  entertainment: { ar: "ترفيه", en: "Entertainment" },
  exhibition: { ar: "معارض", en: "Exhibitions" },
  sports: { ar: "رياضة", en: "Sports" },
  community: { ar: "مجتمعية", en: "Community Events" },
  corporate: { ar: "شركات", en: "Corporate Events" },
  conference: { ar: "مؤتمرات", en: "Conferences" },
};
