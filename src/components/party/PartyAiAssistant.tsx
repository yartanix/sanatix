"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, Send, Loader2, Check } from "lucide-react";
import { budgetLabel, needLabel } from "@/lib/party-planner";

export interface AiDraft {
  title?: string;
  startsAtLabel?: string;
  city?: string;
  budget?: string;
  needs?: string[];
  venueLabel?: string;
  guestCount?: number;
}

export interface AiPatch {
  title?: string;
  budget?: string;
  addNeeds?: string[];
  removeNeeds?: string[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  patch?: AiPatch | null;
  applied?: boolean;
}

// The last-step assistant: a handful of tailored suggestions on arrival,
// plus a small scoped chat the organizer can use to tweak budget/title/
// categories in their own words instead of clicking back through steps.
// Every patch it proposes is shown plainly before it's applied, and
// "applying" it just re-navigates the review step with updated params —
// same mechanism as every other edit in this wizard, so there's nothing
// the chat can change that the organizer can't see or undo by hand.
export default function PartyAiAssistant({
  isRTL,
  draft,
  onApplyPatch,
}: {
  isRTL: boolean;
  draft: AiDraft;
  onApplyPatch: (patch: AiPatch) => void;
}) {
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const fetchedOnce = useRef(false);

  useEffect(() => {
    if (fetchedOnce.current) return;
    fetchedOnce.current = true;
    fetch("/api/parties/ai-assist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "suggest", draft }),
    })
      .then((r) => r.json())
      .then((data) => setSuggestions((data.suggestions ?? []).map((s: { text: string }) => s.text)))
      .catch(() => setSuggestions([]));
    // Only ever fetched once, for the draft as it stood on arrival —
    // re-fetching on every param edit would be chatty and the chat
    // itself covers "something changed, what now."
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send() {
    const text = input.trim();
    if (!text || sending) return;
    const history = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: "user", content: text }]);
    setInput("");
    setSending(true);
    try {
      const res = await fetch("/api/parties/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "chat", draft, message: text, history }),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply, patch: data.patch ?? null }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: isRTL ? "حدث خطأ، حاول مرة أخرى" : "Something went wrong — try again", patch: null },
      ]);
    } finally {
      setSending(false);
    }
  }

  function describePatch(patch: AiPatch): string {
    const parts: string[] = [];
    if (patch.title) parts.push(isRTL ? `العنوان → ${patch.title}` : `Title → ${patch.title}`);
    if (patch.budget) parts.push(isRTL ? `الميزانية → ${budgetLabel(patch.budget, isRTL)}` : `Budget → ${budgetLabel(patch.budget, isRTL)}`);
    if (patch.addNeeds && patch.addNeeds.length > 0) {
      parts.push((isRTL ? "إضافة: " : "Add: ") + patch.addNeeds.map((k) => needLabel(k, isRTL)).join(", "));
    }
    if (patch.removeNeeds && patch.removeNeeds.length > 0) {
      parts.push((isRTL ? "إزالة: " : "Remove: ") + patch.removeNeeds.map((k) => needLabel(k, isRTL)).join(", "));
    }
    return parts.join(" · ");
  }

  function apply(index: number, patch: AiPatch) {
    onApplyPatch(patch);
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, applied: true } : m)));
  }

  return (
    <div className="bg-white rounded-2xl border border-black/5 p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles size={16} className="text-brand-gold" />
        <h2 className="font-bold text-brand-midnight text-sm">
          {isRTL ? "مساعد التخطيط" : "Planning assistant"}
        </h2>
      </div>

      {suggestions === null ? (
        <p className="text-xs text-brand-ink/40 flex items-center gap-1.5">
          <Loader2 size={12} className="animate-spin" /> {isRTL ? "جارٍ التحضير..." : "Thinking..."}
        </p>
      ) : suggestions.length > 0 ? (
        <ul className="space-y-1.5">
          {suggestions.map((s, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-brand-ink/70">
              <span className="mt-1.5 w-1 h-1 rounded-full bg-brand-gold shrink-0" />
              {s}
            </li>
          ))}
        </ul>
      ) : null}

      {messages.length > 0 && (
        <div className="space-y-3 border-t border-black/5 pt-4">
          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "text-end" : ""}>
              <p
                className={`inline-block text-sm rounded-2xl px-3.5 py-2 max-w-[90%] ${
                  m.role === "user" ? "bg-brand-midnight text-white" : "bg-brand-warm-white text-brand-ink/80"
                }`}
              >
                {m.content}
              </p>
              {m.patch && (
                <div className="mt-1.5">
                  {m.applied ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <Check size={12} /> {isRTL ? "تم التطبيق" : "Applied"}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => apply(i, m.patch!)}
                      className="text-xs font-semibold text-brand-gold border border-brand-gold/40 rounded-full px-3 py-1 hover:bg-brand-sand transition-colors"
                    >
                      {isRTL ? "تطبيق: " : "Apply: "}
                      {describePatch(m.patch)}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isRTL ? "مثال: اجعلها فاخرة وأضف دي جي" : "e.g. make it premium and add a DJ"}
          className="flex-1 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm text-brand-midnight placeholder:text-brand-ink/35 focus:outline-none focus:border-brand-gold/50"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="shrink-0 w-10 h-10 rounded-xl bg-brand-midnight text-white flex items-center justify-center disabled:opacity-40 hover:bg-brand-midnight/90 transition-colors"
        >
          {sending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
        </button>
      </form>
      <p className="text-[11px] text-brand-ink/35">
        {isRTL
          ? "يمكن للمساعد تعديل العنوان أو الميزانية أو الفئات فقط — لا يمكنه إنشاء المناسبة أو إضافة ضيوف"
          : "The assistant can only adjust the title, budget, or categories — it can't create the event or add guests for you"}
      </p>
    </div>
  );
}
