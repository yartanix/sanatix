"use client";

import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/routing";
import { Contact, Trash2, UserPlus, ArrowRight } from "lucide-react";

// Same feature-detected device contact picker GuestManager uses on the
// party dashboard — duplicated here (rather than imported) because this
// step runs before the party exists, so it can't reuse GuestManager's
// add/remove calls, which both need a real partyId.
interface ContactsSelectAPI {
  select: (properties: string[], options?: { multiple?: boolean }) => Promise<{ name?: string[]; tel?: string[] }[]>;
}
declare global {
  interface Navigator {
    contacts?: ContactsSelectAPI;
  }
}

export interface DraftGuest {
  name: string;
  phone?: string;
}

// Step 5 — pick who to invite before the event is even created. Nothing
// here touches the database: the list travels forward as a query param
// (like every other answer in this wizard) and is only actually written
// as party_guests rows once the organizer presses "Complete" on the
// review step, via the same bulk-add endpoint the party dashboard uses.
export default function PartyGuestsStep({
  isRTL,
  initialGuests,
  restParams,
  continueStep = "review",
}: {
  isRTL: boolean;
  initialGuests: DraftGuest[];
  restParams: Record<string, string>;
  continueStep?: string;
}) {
  const router = useRouter();
  const [guests, setGuests] = useState<DraftGuest[]>(initialGuests);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contactsSupported, setContactsSupported] = useState(false);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);

  useEffect(() => {
    setContactsSupported(typeof navigator !== "undefined" && !!navigator.contacts);
  }, []);

  function addGuest(g: DraftGuest) {
    if (!g.name.trim()) return;
    setGuests((prev) => [...prev, { name: g.name.trim(), phone: g.phone?.trim() || undefined }]);
  }

  function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    addGuest({ name, phone });
    setName("");
    setPhone("");
  }

  async function handlePickFromContacts() {
    if (!navigator.contacts) return;
    setPickerNotice(null);
    try {
      const selected = await navigator.contacts.select(["name", "tel"], { multiple: true });
      // A contact can come back with an empty name array — no saved name,
      // or the person untoggled "name" in the native sharing prompt — so
      // fall back to the phone number rather than silently dropping them.
      let added = 0;
      selected.forEach((c) => {
        const name = c.name?.[0]?.trim();
        const phone = c.tel?.[0]?.trim();
        const guestName = name || phone;
        if (!guestName) return;
        addGuest({ name: guestName, phone });
        added += 1;
      });
      if (selected.length === 0) {
        // User picked zero contacts — not an error, nothing to say.
      } else if (added === 0) {
        setPickerNotice(
          isRTL
            ? "تعذّر الحصول على اسم أو رقم هاتف من جهات الاتصال المحددة"
            : "Couldn't get a name or phone number from the selected contact(s)"
        );
      }
    } catch {
      // User cancelled the picker — nothing to do.
    }
  }

  function removeGuest(index: number) {
    setGuests((prev) => prev.filter((_, i) => i !== index));
  }

  // "Continue" and "Skip" both carry forward whatever's already been
  // added — skipping means "I don't need to add more right now," never
  // "discard what I just picked."
  function goTo(step: string) {
    const params = new URLSearchParams(restParams);
    params.set("step", step);
    if (guests.length > 0) params.set("guests", JSON.stringify(guests));
    else params.delete("guests");
    router.push(`/plan-a-party?${params.toString()}`);
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-brand-midnight mb-2">
          {isRTL ? "من تريد دعوته؟" : "Who do you want to invite?"}
        </h1>
        <p className="text-sm text-brand-ink/55">
          {isRTL ? "اختياري — يمكنك إضافة الضيوف الآن أو لاحقاً من صفحة المناسبة" : "Optional — you can add guests now, or later from the event page"}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-black/5 p-5 space-y-4 mb-6">
        {contactsSupported && (
          <button
            type="button"
            onClick={handlePickFromContacts}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-brand-gold/40 py-3 text-sm font-semibold text-brand-gold hover:bg-brand-sand transition-colors"
          >
            <Contact size={16} />
            {isRTL ? "اختر من جهات الاتصال" : "Get from my contacts"}
          </button>
        )}

        {pickerNotice && (
          <p className="text-xs text-amber-600 -mt-1">{pickerNotice}</p>
        )}

        <form onSubmit={handleManualAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isRTL ? "اسم الضيف" : "Guest name"}
            className="flex-1 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-brand-midnight placeholder:text-brand-ink/35 focus:outline-none focus:border-brand-gold/50"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={isRTL ? "رقم الهاتف (اختياري)" : "Phone (optional)"}
            className="flex-1 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-brand-midnight placeholder:text-brand-ink/35 focus:outline-none focus:border-brand-gold/50"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="shrink-0 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-midnight text-white text-sm font-semibold disabled:opacity-40 hover:bg-brand-midnight/90 transition-colors"
          >
            <UserPlus size={15} />
            {isRTL ? "إضافة" : "Add"}
          </button>
        </form>
      </div>

      {guests.length > 0 && (
        <div className="space-y-2 mb-8">
          <p className="text-xs font-semibold text-brand-ink/45">
            {isRTL ? `${guests.length} ضيف مُضاف` : `${guests.length} guest${guests.length === 1 ? "" : "s"} added`}
          </p>
          {guests.map((g, i) => (
            <div key={`${g.name}-${i}`} className="flex items-center justify-between gap-3 bg-white rounded-xl border border-black/5 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-brand-midnight truncate">{g.name}</p>
                {g.phone && <p className="text-xs text-brand-ink/45">{g.phone}</p>}
              </div>
              <button
                type="button"
                onClick={() => removeGuest(i)}
                className="w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-brand-ink/35 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                title={isRTL ? "إزالة" : "Remove"}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={() => goTo(continueStep)}
          className="inline-flex items-center justify-center gap-2 bg-gradient-to-br from-brand-gold-light to-brand-gold text-brand-midnight font-semibold py-3 px-8 rounded-xl text-sm hover:opacity-90 transition-opacity"
        >
          {isRTL ? "متابعة إلى المراجعة" : "Continue to review"}
          <ArrowRight size={14} className={isRTL ? "rotate-180" : ""} />
        </button>
        {guests.length === 0 && (
          <button
            type="button"
            onClick={() => goTo(continueStep)}
            className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-brand-ink/50 hover:text-brand-gold py-3 px-4"
          >
            {isRTL ? "تخطَّ هذه الخطوة" : "Skip for now"}
          </button>
        )}
      </div>
    </div>
  );
}
