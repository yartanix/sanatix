import { createClient } from "@/lib/supabase/server";
import { getLocale, getTranslations } from "next-intl/server";
import { PartyPopper, ArrowLeft, ArrowRight } from "lucide-react";
import { Link } from "@/i18n/routing";
import Navbar from "@/components/layout/Navbar";
import OccasionStepForm from "@/components/party/OccasionStepForm";
import PartyPlannerForm from "@/components/party/PartyPlannerForm";
import VenueAndLocationStep from "@/components/party/VenueAndLocationStep";
import PartySuppliersStep, { type SelectedVendor } from "@/components/party/PartySuppliersStep";
import PartyGuestsStep, { type DraftGuest } from "@/components/party/PartyGuestsStep";
import ReviewStep from "@/components/party/ReviewStep";
import PartyWizardNav, { type WizardStepKey } from "@/components/party/PartyWizardNav";
import { PARTY_NEEDS, budgetLabel, needLabel } from "@/lib/party-planner";
import { formatDateRange } from "@/lib/utils";
import type { Venue, Vendor } from "@/types";

interface PageProps {
  searchParams: Promise<{
    title?: string;
    date?: string;
    time?: string;
    endTime?: string;
    city?: string;
    budget?: string;
    needs?: string;
    step?: string;
    venueId?: string;
    locName?: string;
    locAddr?: string;
    lat?: string;
    lng?: string;
    guests?: string;
    inviteVendors?: string;
  }>;
}

// The "organize an event" journey, in six steps, each its own URL state
// (shareable/bookmarkable, back-button friendly) rather than client-only
// wizard state:
//   1. Occasion name + start/end time   (no params yet, or step=occasion)
//   2. City / budget / needs            (title+date set, no city yet, or step=preferences)
//   3. Venue or location
//   4. Suppliers — browse by category, add more, or skip  (step=suppliers)
//   5. Guests — add from contacts or manually, or skip    (step=guests)
//   6. Review + Complete                                  (step=review)
//      creates the real party via the same POST /api/parties the
//      standalone "New Party" form uses, then (if guests were added)
//      a share screen to send invites over WhatsApp/other apps.
//
// Every answer collected along the way stays in the URL, so once `city`
// is known the wizard nav bar (PartyWizardNav) can jump straight to any
// step — including one the organizer skipped — without losing anything
// already entered.
export default async function PlanAPartyPage({ searchParams }: PageProps) {
  const {
    title, date, time, endTime, city, budget, needs, step, venueId, locName, locAddr, lat, lng,
    guests: guestsParam, inviteVendors: inviteVendorsParam,
  } = await searchParams;
  const locale = await getLocale();
  const t = await getTranslations();
  const isRTL = locale === "ar";
  const BackIcon = isRTL ? ArrowRight : ArrowLeft;

  const allParams: Record<string, string> = {};
  if (title) allParams.title = title;
  if (date) allParams.date = date;
  if (time) allParams.time = time;
  if (endTime) allParams.endTime = endTime;
  if (city) allParams.city = city;
  if (budget) allParams.budget = budget;
  if (needs) allParams.needs = needs;
  if (venueId) allParams.venueId = venueId;
  if (locName) allParams.locName = locName;
  if (locAddr) allParams.locAddr = locAddr;
  if (lat) allParams.lat = lat;
  if (lng) allParams.lng = lng;
  if (guestsParam) allParams.guests = guestsParam;
  if (inviteVendorsParam) allParams.inviteVendors = inviteVendorsParam;

  function hrefFor(targetStep: WizardStepKey | "suppliers" | "guests" | "review" | "venue", overrides: Record<string, string | undefined> = {}) {
    const params = new URLSearchParams(allParams);
    params.set("step", targetStep);
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) params.delete(k);
      else params.set(k, v);
    }
    return `/plan-a-party?${params.toString()}`;
  }

  const parsedGuests: DraftGuest[] = (() => {
    if (!guestsParam) return [];
    try {
      const arr = JSON.parse(guestsParam);
      if (!Array.isArray(arr)) return [];
      return arr.filter((g): g is DraftGuest => g && typeof g.name === "string").slice(0, 300);
    } catch {
      return [];
    }
  })();

  const parsedInviteVendors: SelectedVendor[] = (() => {
    if (!inviteVendorsParam) return [];
    try {
      const arr = JSON.parse(inviteVendorsParam);
      if (!Array.isArray(arr)) return [];
      return arr.filter(
        (v): v is SelectedVendor => v && typeof v.vendorId === "string" && typeof v.category === "string"
      ).slice(0, 100);
    } catch {
      return [];
    }
  })();

  const wantsOccasion = step === "occasion" || !title || !date;
  const wantsPreferences = !wantsOccasion && (step === "preferences" || !city);
  // Once a city is known, every later step is reachable (they're all
  // optional), so the nav bar — including a one-tap jump back to
  // Review — is worth showing even while editing step 1 or 2.
  const showNav = Boolean(city);

  // ─── Step 1: occasion name + start/end time ─────────────────────
  if (wantsOccasion) {
    return (
      <div className="min-h-screen bg-brand-warm-white">
        <Navbar />
        <div className="max-w-2xl mx-auto px-6 py-12">
          {showNav && <PartyWizardNav current="occasion" buildHref={(k) => hrefFor(k)} isRTL={isRTL} />}
          <div className="text-center mb-8">
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#8A5E12] bg-brand-gold/10 border border-brand-gold/30 rounded-full px-4 py-2 mb-5">
              <PartyPopper size={13} />
              {isRTL ? "تنظيم مناسبة" : "Organize an Event"}
            </span>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-midnight mb-3">
              {isRTL ? "خطط لمناسبتك" : "Plan your event"}
            </h1>
            <p className="text-brand-ink/55 text-sm">
              {isRTL ? "لنبدأ باسم المناسبة وتاريخها" : "Let's start with what you're organizing, and when"}
            </p>
          </div>
          <OccasionStepForm
            isRTL={isRTL}
            initialTitle={title}
            initialDate={date}
            initialTime={time}
            initialEndTime={endTime}
            restParams={allParams}
          />
        </div>
      </div>
    );
  }

  // ─── Step 2: city / budget / needs ───────────────────────────────
  if (wantsPreferences) {
    return (
      <div className="min-h-screen bg-brand-warm-white">
        <Navbar />
        <div className="max-w-2xl mx-auto px-6 py-12">
          {showNav && <PartyWizardNav current="preferences" buildHref={(k) => hrefFor(k)} isRTL={isRTL} />}
          <div className="text-center mb-8">
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-[#8A5E12] bg-brand-gold/10 border border-brand-gold/30 rounded-full px-4 py-2 mb-5">
              <PartyPopper size={13} />
              {title}
            </span>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-brand-midnight mb-3">
              {isRTL ? "أخبرنا المزيد" : "Tell us a bit more"}
            </h1>
            <p className="text-brand-ink/55 text-sm">
              {isRTL
                ? "أجب عن بضعة أسئلة ونقترح عليك أفضل القاعات والموردين"
                : "Answer a few quick questions and we'll match you with the right venues and vendors"}
            </p>
          </div>
          <PartyPlannerForm
            isRTL={isRTL}
            title={title!}
            date={date!}
            time={time ?? "17:00"}
            endTime={endTime}
            initialCity={city}
            initialBudget={budget}
            initialNeeds={needs ? needs.split(",").filter(Boolean) : undefined}
            restParams={allParams}
          />
        </div>
      </div>
    );
  }

  const selectedNeeds = (needs ?? "").split(",").filter(Boolean);
  const wantsVenue = selectedNeeds.includes("venue");
  const vendorNeedKeys = selectedNeeds.filter((k) => k !== "venue");

  const supabase = await createClient();

  // ─── Step 4: suppliers ───────────────────────────────────────────
  if (step === "suppliers") {
    const vendorResults = await Promise.all(
      vendorNeedKeys.map((key) => {
        const need = PARTY_NEEDS.find((n) => n.key === key);
        const category = need?.vendorCategory;
        if (!category) return Promise.resolve({ category: key, need, vendors: [] as Vendor[] });
        return supabase
          .from("vendors")
          .select("*")
          .eq("city", city)
          .eq("category", category)
          .eq("is_verified", true)
          .order("is_featured", { ascending: false })
          .order("rating", { ascending: false })
          .limit(4)
          .then((res) => ({ category: key, need, vendors: (res.data ?? []) as Vendor[] }));
      })
    );
    const addableNeeds = PARTY_NEEDS.filter((n) => n.key !== "venue" && !selectedNeeds.includes(n.key));

    return (
      <div className="min-h-screen bg-brand-warm-white">
        <Navbar />
        <div className="max-w-6xl mx-auto px-6 py-10">
          {showNav && <PartyWizardNav current="suppliers" buildHref={(k) => hrefFor(k)} isRTL={isRTL} />}
          <PartySuppliersStep
            isRTL={isRTL}
            locale={locale}
            t={t}
            city={city!}
            vendorResults={vendorResults}
            addableNeeds={addableNeeds}
            initialSelection={parsedInviteVendors}
            buildHref={(newVendorKeys) => {
              const combined = wantsVenue ? [...newVendorKeys, "venue"] : newVendorKeys;
              return hrefFor("suppliers", { needs: combined.length > 0 ? combined.join(",") : undefined });
            }}
            continueHref={(selection) =>
              hrefFor("guests", { inviteVendors: selection.length > 0 ? JSON.stringify(selection) : undefined })
            }
          />
        </div>
      </div>
    );
  }

  // ─── Step 5: guests ───────────────────────────────────────────────
  if (step === "guests") {
    return (
      <div className="min-h-screen bg-brand-warm-white">
        <Navbar />
        <div className="max-w-2xl mx-auto px-6 py-10">
          {showNav && <PartyWizardNav current="guests" buildHref={(k) => hrefFor(k)} isRTL={isRTL} />}
          <PartyGuestsStep isRTL={isRTL} initialGuests={parsedGuests} restParams={allParams} continueStep="review" />
        </div>
      </div>
    );
  }

  // ─── Step 6: review + complete ───────────────────────────────────
  if (step === "review") {
    let selectedVenue: Venue | null = null;
    if (venueId) {
      const { data } = await supabase.from("venues").select("*").eq("id", venueId).maybeSingle();
      selectedVenue = (data as Venue) ?? null;
    }

    const startsAtObj = new Date(`${date}T${time || "17:00"}:00`);
    const startsAt = startsAtObj.toISOString();
    let endsAt: string | null = null;
    if (endTime) {
      let endObj = new Date(`${date}T${endTime}:00`);
      if (endObj.getTime() <= startsAtObj.getTime()) endObj = new Date(endObj.getTime() + 24 * 60 * 60 * 1000);
      endsAt = endObj.toISOString();
    }
    const dateLabel = formatDateRange(startsAt, endsAt, isRTL ? "ar-SA" : "en-US");

    const needLabels = selectedNeeds.map((k) => needLabel(k, isRTL));
    const venueName = selectedVenue ? (isRTL ? selectedVenue.name_ar : selectedVenue.name_en) : null;
    const customLocLabel = !selectedVenue && (locName || locAddr) ? [locName, locAddr].filter(Boolean).join(" · ") : null;

    const notesParts: string[] = [`${isRTL ? "الميزانية" : "Budget"}: ${budgetLabel(budget ?? "mid", isRTL)}`];
    if (needLabels.length > 0) notesParts.push(`${isRTL ? "الاحتياجات" : "Needs"}: ${needLabels.join(", ")}`);

    return (
      <div className="min-h-screen bg-brand-warm-white">
        <Navbar />
        <div className="px-6 py-12">
          <div className="max-w-xl mx-auto">
            {showNav && <PartyWizardNav current="review" buildHref={(k) => hrefFor(k)} isRTL={isRTL} />}
          </div>
          <ReviewStep
            isRTL={isRTL}
            summary={{
              title: title!,
              dateLabel,
              cityLabel: city!,
              budgetLabel: budgetLabel(budget ?? "mid", isRTL),
              needLabels,
              venueLabel: venueName ? `${venueName} (${selectedVenue?.city})` : null,
              locationLabel: customLocLabel,
            }}
            payload={{
              title: title!,
              startsAt,
              endsAt,
              locationName: venueName ?? locName ?? null,
              locationAddress: selectedVenue?.address ?? locAddr ?? null,
              lat: selectedVenue?.lat ?? (lat ? Number(lat) : null),
              lng: selectedVenue?.lng ?? (lng ? Number(lng) : null),
              notes: notesParts.join(" · "),
            }}
            guests={parsedGuests}
            inviteVendors={parsedInviteVendors}
            editHrefs={{
              occasion: hrefFor("occasion"),
              preferences: hrefFor("preferences"),
              venue: hrefFor("venue"),
              suppliers: hrefFor("suppliers"),
              guests: hrefFor("guests"),
            }}
            currentParams={allParams}
          />
        </div>
      </div>
    );
  }

  // ─── Step 3: venue / location (default) ──────────────────────────
  const { data: venueRows } = await supabase.from("venues").select("*").eq("city", city).eq("is_published", true).limit(20);
  const venues = ((venueRows ?? []) as Venue[])
    .sort((a, b) => (a.venue_type === "kids_play_center" ? -1 : 0) - (b.venue_type === "kids_play_center" ? -1 : 0))
    .slice(0, 6);

  return (
    <div className="min-h-screen bg-brand-warm-white">
      <Navbar />
      <div className="max-w-6xl mx-auto px-6 py-10">
        {showNav && <PartyWizardNav current="venue" buildHref={(k) => hrefFor(k)} isRTL={isRTL} />}
        <Link href={hrefFor("preferences")} className="inline-flex items-center gap-1.5 text-xs text-brand-ink/50 hover:text-brand-gold mb-4">
          <BackIcon size={13} /> {isRTL ? "تعديل البحث" : "Edit search"}
        </Link>

        <div className="mb-10">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-brand-midnight mb-2">
            {isRTL ? `خيارات مناسبتك في ${city}` : `Event options in ${city}`}
          </h1>
          <p className="text-sm text-brand-ink/55">
            {isRTL ? "ميزانية" : "Budget"}: {budgetLabel(budget ?? "mid", isRTL)}
          </p>
        </div>

        <VenueAndLocationStep isRTL={isRTL} venues={venues} showVenues={wantsVenue} baseParams={allParams} />
      </div>
    </div>
  );
}
