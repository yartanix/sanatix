import { createClient } from "@/lib/supabase/server";
import { notifyUserPush } from "@/lib/notifications/notify-user";
import { z } from "zod";
import { NextResponse, after } from "next/server";

const respondSchema = z.object({
  vendorResponse: z.string().min(1).max(2000),
  status: z.enum(["responded", "closed"]).optional(),
});

// Responding is the only write a vendor can make on an inquiry — the
// DB trigger (enforce_vendor_inquiries_response_only, migration 016)
// is the real enforcement; this route just gives it a narrow, typed
// surface rather than forwarding an arbitrary PATCH body.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = respondSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("vendor_inquiries")
    .update({
      vendor_response: parsed.data.vendorResponse,
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
    })
    .eq("id", id)
    .select("*, vendors(name_en)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Best-effort: let whoever sent the inquiry know a vendor replied. Only
  // meaningful when the inquiry was sent by a signed-in user (a guest
  // inquiry with no account has nowhere to push to) and there's actually
  // something to notify about a login-less guest sees via email/phone only.
  if (data?.user_id) {
    const vendorName = (data as { vendors?: { name_en?: string } }).vendors?.name_en ?? "A vendor";
    after(() =>
      notifyUserPush(
        data.user_id as string,
        "Vendor replied",
        `${vendorName} responded to your inquiry`,
        { type: "vendor_inquiry_response", inquiryId: id }
      ).catch((err) => console.error("notifyUserPush (inquiry response) failed:", err))
    );
  }

  return NextResponse.json(data);
}
