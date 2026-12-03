import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/notifications/notify-user";
import { z } from "zod";
import { NextResponse, after } from "next/server";

const decisionSchema = z.object({ decision: z.enum(["accepted", "declined"]) });

// Organizer accepts or declines a vendor's submitted offer (migration 030,
// respond_to_vendor_offer). An "accepted" row is what makes the event show
// up on the vendor's "events I've participated in" list in the supplier app.
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; invitationId: string }> }
) {
  const { invitationId } = await params;
  const parsed = decisionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { error } = await supabase.rpc("respond_to_vendor_offer", {
    p_invitation_id: invitationId,
    p_decision: parsed.data.decision,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  after(() =>
    notifyVendorOfDecision(invitationId, parsed.data.decision).catch((err) =>
      console.error("notifyVendorOfDecision failed:", err)
    )
  );

  return NextResponse.json({ ok: true });
}

async function notifyVendorOfDecision(invitationId: string, decision: "accepted" | "declined") {
  const admin = createAdminClient();
  const { data: invitation } = await admin
    .from("event_vendor_invitations")
    .select("vendor_id, event_id, vendors(owner_id), events(title_en)")
    .eq("id", invitationId)
    .maybeSingle();

  const ownerId = (invitation as unknown as { vendors: { owner_id: string } | null } | null)?.vendors?.owner_id;
  if (!ownerId) return;
  const eventTitle = (invitation as unknown as { events: { title_en: string } | null } | null)?.events?.title_en ?? "the event";

  await notifyUser(
    ownerId,
    "event_vendor_offer_decision",
    decision === "accepted" ? "Your offer was accepted!" : "Offer update",
    decision === "accepted"
      ? `Your offer for ${eventTitle} was accepted — you're confirmed for this event.`
      : `Your offer for ${eventTitle} wasn't selected this time.`,
    { eventId: invitation?.event_id, invitationId }
  );
}
