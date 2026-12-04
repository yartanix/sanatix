import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

interface Params {
  params: Promise<{ id: string }>;
}

const vendorSchema = z.object({
  vendorId: z.string().uuid(),
  // The supplier category this vendor was picked under in the wizard
  // (e.g. "catering") — stored on the invitation for display, same as
  // the organizer-side event flow (migration 030).
  category: z.string().max(60).nullable().optional(),
});
const bodySchema = z.object({
  vendors: z.array(vendorSchema).min(1).max(100),
  message: z.string().max(500).nullable().optional(),
});

// Host picks one or more vendors (or "select all") on the Plan-a-Party
// wizard's Suppliers step and sends them a real bid invitation — the
// same event_vendor_invitations row an organizer's event-side invite
// creates (migration 030), just pointed at a party instead (migration
// 032). Shows up immediately in the vendor's Supplier app Invitations
// tab. Grouped by category so each group shares one invite_vendors_to_party
// call (and therefore one shared `message`/`category` on every row).
export async function POST(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: party } = await supabase
    .from("parties")
    .select("id")
    .eq("id", id)
    .eq("host_id", user.id)
    .single();
  if (!party) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }

  const byCategory = new Map<string, string[]>();
  for (const v of parsed.data.vendors) {
    const key = v.category ?? "";
    const list = byCategory.get(key) ?? [];
    list.push(v.vendorId);
    byCategory.set(key, list);
  }

  const invitedIds: string[] = [];
  for (const [category, vendorIds] of byCategory) {
    const { data, error } = await supabase.rpc("invite_vendors_to_party", {
      p_party_id: id,
      p_vendor_ids: vendorIds,
      p_category: category || null,
      p_message: parsed.data.message ?? null,
    });
    // Best-effort per group — a vendor already invited just comes back
    // empty for that group (on conflict do nothing), not an error.
    if (!error && data) invitedIds.push(...(data as string[]));
  }

  return NextResponse.json({ invited: invitedIds.length }, { status: 201 });
}
