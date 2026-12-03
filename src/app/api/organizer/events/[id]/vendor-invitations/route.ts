import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyUser } from "@/lib/notifications/notify-user";
import { z } from "zod";
import { NextResponse, after } from "next/server";

// Organizer invites one vendor to submit a priced offer for this event
// (migration 030, invite_vendor_to_event). Distinct from EventInviteManager
// /add_event_invite, which invites a Sanatix *user attendee*, not a vendor.
const inviteSchema = z.object({
  vendorId: z.string().uuid(),
  category: z.string().max(60).optional(),
  message: z.string().max(1000).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: eventId } = await params;
  const parsed = inviteSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data: invitationId, error } = await supabase.rpc("invite_vendor_to_event", {
    p_event_id: eventId,
    p_vendor_id: parsed.data.vendorId,
    p_category: parsed.data.category ?? null,
    p_message: parsed.data.message ?? null,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  after(() =>
    notifyVendorOfInvitation(parsed.data.vendorId, eventId).catch((err) =>
      console.error("notifyVendorOfInvitation failed:", err)
    )
  );

  return NextResponse.json({ id: invitationId }, { status: 201 });
}

async function notifyVendorOfInvitation(vendorId: string, eventId: string) {
  const admin = createAdminClient();
  const { data: vendor } = await admin.from("vendors").select("owner_id").eq("id", vendorId).maybeSingle();
  if (!vendor?.owner_id) return;

  const { data: event } = await admin.from("events").select("title_en").eq("id", eventId).maybeSingle();

  await notifyUser(
    vendor.owner_id,
    "event_vendor_invitation",
    "New event invitation",
    `You've been invited to submit an offer for ${event?.title_en ?? "an event"}`,
    { eventId, vendorId }
  );
}
