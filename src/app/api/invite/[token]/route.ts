import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendExpoPushNotifications } from "@/lib/push/send-expo-push";
import { NextRequest, NextResponse, after } from "next/server";
import { shareTokenSchema, shareRsvpSubmitSchema } from "@/lib/validation/schemas";
import type { PartySharePreview, RsvpDetails } from "@/types";

interface Params {
  params: Promise<{ token: string }>;
}

// Same no-auth-by-design pattern as /api/rsvp/[token]: the token in the
// URL is the credential. The difference is this one is the party's own
// public, party-level `share_token` (migration 033) rather than a single
// guest's personal rsvp_token -- the preview it returns has no guest
// list and no entry code, and the only write it allows is creating one
// brand-new guest row for whoever is using the link right now.
export async function GET(_req: NextRequest, { params }: Params) {
  const { token } = await params;
  if (!shareTokenSchema.safeParse(token).success) {
    return NextResponse.json({ error: "Invalid link" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_party_share_preview", { token }).maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  return NextResponse.json({ preview: data as PartySharePreview });
}

export async function POST(req: NextRequest, { params }: Params) {
  const { token } = await params;
  if (!shareTokenSchema.safeParse(token).success) {
    return NextResponse.json({ error: "Invalid link" }, { status: 400 });
  }

  const json = await req.json().catch(() => null);
  const parsed = shareRsvpSubmitSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request" },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: rsvpToken, error } = await supabase.rpc("rsvp_via_share_link", {
    token,
    guest_name: parsed.data.name,
    guest_phone: parsed.data.phone ?? null,
    new_status: parsed.data.status,
    new_guest_count: parsed.data.guestCount ?? 1,
    new_custom_answer: parsed.data.customAnswer ?? null,
  });

  if (error || !rsvpToken) {
    return NextResponse.json({ error: "Invalid share link" }, { status: 404 });
  }

  // Best-effort host notification, same as the per-guest RSVP route --
  // never blocks or fails the response the guest is waiting on.
  after(() =>
    notifyHostOfShareRsvp(rsvpToken as string, parsed.data.status).catch((err) =>
      console.error("notifyHostOfShareRsvp failed:", err)
    )
  );

  return NextResponse.json({ rsvpToken }, { status: 201 });
}

async function notifyHostOfShareRsvp(rsvpToken: string, status: "yes" | "no" | "maybe") {
  const supabase = await createClient();
  const { data: rpcData } = await supabase.rpc("get_rsvp_details", { token: rsvpToken }).maybeSingle();
  if (!rpcData) return;
  const details = rpcData as RsvpDetails;

  const admin = createAdminClient();
  const { data: party } = await admin
    .from("parties")
    .select("host_id")
    .eq("id", details.party_id)
    .maybeSingle();
  if (!party) return;

  const { data: tokens } = await admin
    .from("push_tokens")
    .select("expo_push_token")
    .eq("user_id", party.host_id);
  if (!tokens || tokens.length === 0) return;

  const statusLabel = status === "yes" ? "is coming" : status === "no" ? "can't make it" : "might come";
  await sendExpoPushNotifications(
    tokens.map((t) => t.expo_push_token),
    "New RSVP",
    `${details.guest_name} ${statusLabel} to ${details.title} (via your share link)`,
    { partyId: details.party_id }
  );
}
