import { Link } from "@/i18n/routing";
import { Check } from "lucide-react";

export type WizardStepKey = "occasion" | "preferences" | "venue" | "suppliers" | "guests" | "review";

const STEP_ORDER: WizardStepKey[] = ["occasion", "preferences", "venue", "suppliers", "guests", "review"];

const STEP_LABEL: Record<WizardStepKey, { en: string; ar: string }> = {
  occasion: { en: "Occasion", ar: "المناسبة" },
  preferences: { en: "Preferences", ar: "التفاصيل" },
  venue: { en: "Venue", ar: "الموقع" },
  suppliers: { en: "Suppliers", ar: "الموردون" },
  guests: { en: "Guests", ar: "الضيوف" },
  review: { en: "Review", ar: "المراجعة" },
};

// Shown on every step once enough is known to make the rest of the
// journey reachable (we gate on `city` being set — see plan-a-party's
// page.tsx). Every pill is a real link built from the full set of
// answers collected so far, so jumping to any step — including one the
// organizer skipped — never loses what they already entered: that step
// just opens pre-filled (or, for Suppliers/Guests, simply ready to use).
export default function PartyWizardNav({
  current,
  buildHref,
  isRTL,
}: {
  current: WizardStepKey;
  buildHref: (step: WizardStepKey) => string;
  isRTL: boolean;
}) {
  const currentIndex = STEP_ORDER.indexOf(current);

  return (
    <nav className="mb-8 -mx-1 overflow-x-auto">
      <ol className="flex items-center gap-1.5 min-w-max px-1">
        {STEP_ORDER.map((key, i) => {
          const isCurrent = key === current;
          const isDone = i < currentIndex;
          return (
            <li key={key} className="flex items-center gap-1.5">
              <Link
                href={buildHref(key)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  isCurrent
                    ? "bg-brand-midnight text-white"
                    : isDone
                      ? "bg-brand-gold/15 text-[#8A5E12] hover:bg-brand-gold/25"
                      : "bg-black/5 text-brand-ink/50 hover:bg-black/10"
                }`}
              >
                {isDone ? <Check size={11} /> : <span className="opacity-60">{i + 1}</span>}
                {isRTL ? STEP_LABEL[key].ar : STEP_LABEL[key].en}
              </Link>
              {i < STEP_ORDER.length - 1 && <span className="w-3 h-px bg-black/10 shrink-0" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
