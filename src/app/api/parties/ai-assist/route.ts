import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PARTY_NEEDS, BUDGET_LEVELS } from "@/lib/party-planner";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5";

// Powers the "organize an event" wizard's last-step assistant: a short
// list of tailored suggestions on arrival, plus a scoped chat the
// organizer can use to tweak the draft in their own words ("make it
// premium", "add a photographer") instead of clicking back through
// steps. Same fail-soft-not-fail-closed posture as the rest of this
// feature is optional polish, not a gate: if the model call fails for
// any reason, we return an empty/neutral result rather than erroring
// the page, since nothing about creating the event depends on this.
//
// The chat is deliberately scoped to fields the wizard already exposes
// via query params (title, budget, needs) — not open-ended site
// actions — so every patch it proposes is something the review page can
// actually apply by re-navigating with updated params, and the
// organizer can always see/undo it like any other step edit.

const draftSchema = z.object({
  title: z.string().max(200).optional(),
  startsAtLabel: z.string().max(200).optional(),
  city: z.string().max(100).optional(),
  budget: z.string().max(40).optional(),
  needs: z.array(z.string().max(60)).max(20).optional(),
  venueLabel: z.string().max(200).optional(),
  guestCount: z.number().max(1000).optional(),
});

const bodySchema = z.object({
  mode: z.enum(["suggest", "chat"]),
  draft: draftSchema,
  message: z.string().max(500).optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(800) })).max(8).optional(),
});

const NEED_KEYS = PARTY_NEEDS.map((n) => n.key);
const BUDGET_KEYS = BUDGET_LEVELS.map((b) => b.key);

function describeDraft(draft: z.infer<typeof draftSchema>): string {
  const lines = [
    draft.title ? `Title: ${draft.title}` : null,
    draft.startsAtLabel ? `When: ${draft.startsAtLabel}` : null,
    draft.city ? `City: ${draft.city}` : null,
    draft.budget ? `Budget level: ${draft.budget}` : null,
    draft.needs && draft.needs.length > 0 ? `Categories already chosen: ${draft.needs.join(", ")}` : "Categories already chosen: none",
    draft.venueLabel ? `Venue: ${draft.venueLabel}` : "Venue: not picked yet",
    typeof draft.guestCount === "number" ? `Guests added so far: ${draft.guestCount}` : "Guests added so far: 0",
  ].filter(Boolean);
  return lines.join("\n");
}

function getClient(): Anthropic | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  return new Anthropic({ apiKey });
}

function extractJson(text: string): unknown | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  const { mode, draft, message, history } = parsed.data;

  const client = getClient();
  if (!client) {
    return mode === "suggest"
      ? NextResponse.json({ suggestions: [] })
      : NextResponse.json({ reply: "I can't reach the assistant right now — you can still finish and create the event normally.", patch: null });
  }

  try {
    if (mode === "suggest") {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 500,
        messages: [
          {
            role: "user",
            content: `You are a helpful event-planning assistant inside Sanatix, a GCC events marketplace. An organizer is partway through creating an event and is about to confirm it. Based ONLY on the draft below, give up to 4 short, concrete, actionable suggestions to improve their plan — things like categories of supplier they haven't picked yet, a sensible next step, or a timing/logistics reminder (e.g. inviting guests early, confirming venue capacity against guest count). Do NOT invent or assert specific real-world facts you can't know (public holidays, named vendors, prices, weather) — reason only from what's in the draft.

Valid supplier category keys you may reference by name (not key) are: ${NEED_KEYS.join(", ")}.

Draft:
${describeDraft(draft)}

Respond with ONLY a JSON object, no other text: {"suggestions": [{"text": "<one short sentence, same language the title/city suggest — Arabic if they look Arabic, otherwise English>"}]}. Return fewer than 4 if you don't have that many genuinely useful suggestions — never pad with generic filler.`,
          },
        ],
      });
      const text = response.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
      const obj = extractJson(text) as { suggestions?: { text?: string }[] } | null;
      const suggestions = (obj?.suggestions ?? [])
        .map((s) => ({ text: (s.text ?? "").trim() }))
        .filter((s) => s.text.length > 0)
        .slice(0, 4);
      return NextResponse.json({ suggestions });
    }

    // mode === "chat"
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 400,
      messages: [
        {
          role: "user",
          content: `You are Sanatix's event-planning assistant, embedded in the last step of the "organize an event" wizard. The organizer can ask you to tweak their draft in plain language. You may ONLY propose changes to these fields, and only with these exact values:
- title: any short string
- budget: one of ${BUDGET_KEYS.join(", ")}
- addNeeds: an array of zero or more of these category keys: ${NEED_KEYS.join(", ")}
- removeNeeds: an array of zero or more of the same category keys

You cannot create the event, add guests, pick a venue, change the date, or do anything outside those four fields — if asked, say so briefly and suggest they use the matching step instead.

Current draft:
${describeDraft(draft)}

Conversation so far:
${(history ?? []).map((h) => `${h.role}: ${h.content}`).join("\n") || "(none yet)"}

Organizer's new message: "${message ?? ""}"

Respond with ONLY a JSON object, no other text: {"reply": "<short, friendly reply in the same language as the organizer's message>", "patch": {"title"?: string, "budget"?: string, "addNeeds"?: string[], "removeNeeds"?: string[]} | null}. Set "patch" to null if the message was just a question or nothing concrete should change.`,
        },
      ],
    });
    const text = response.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
    const obj = extractJson(text) as { reply?: string; patch?: Record<string, unknown> | null } | null;
    if (!obj || typeof obj.reply !== "string") {
      return NextResponse.json({ reply: "Sorry, I didn't catch that — could you rephrase?", patch: null });
    }

    type Patch = { title?: string; budget?: string; addNeeds?: string[]; removeNeeds?: string[] };
    let patch: Patch | null = null;
    if (obj.patch && typeof obj.patch === "object") {
      const p = obj.patch as Record<string, unknown>;
      const clean: Patch = {};
      if (typeof p.title === "string" && p.title.trim()) clean.title = p.title.trim().slice(0, 200);
      if (typeof p.budget === "string" && BUDGET_KEYS.includes(p.budget)) clean.budget = p.budget;
      if (Array.isArray(p.addNeeds)) clean.addNeeds = p.addNeeds.filter((k): k is string => typeof k === "string" && NEED_KEYS.includes(k));
      if (Array.isArray(p.removeNeeds)) clean.removeNeeds = p.removeNeeds.filter((k): k is string => typeof k === "string" && NEED_KEYS.includes(k));
      if (Object.keys(clean).length > 0) patch = clean;
    }

    return NextResponse.json({ reply: obj.reply, patch });
  } catch (err) {
    console.error("[ai-assist] model call failed:", err);
    return mode === "suggest"
      ? NextResponse.json({ suggestions: [] })
      : NextResponse.json({ reply: "I ran into a problem just now — you can still finish and create the event normally.", patch: null });
  }
}
