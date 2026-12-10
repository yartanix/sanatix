// Mirrors the relevant shapes in the web app's src/types/index.ts —
// kept as a separate copy since this is a standalone Expo project.

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: "customer" | "supplier" | "organizer" | "admin" | "influencer";
}

export interface Vendor {
  id: string;
  owner_id: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  logo_url: string | null;
  cover_url: string | null;
  category: string;
  city: string;
  country: string;
  is_verified: boolean;
  is_featured: boolean;
  is_premium: boolean;
  rating: number | null;
  review_count: number;
  instagram_url: string | null;
  whatsapp: string | null;
  website_url: string | null;
  created_at: string;
}

export type VendorInquiryStatus = "new" | "responded" | "closed";

export interface VendorInquiry {
  id: string;
  vendor_id: string;
  user_id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  event_date: string | null;
  message: string;
  status: VendorInquiryStatus;
  vendor_response: string | null;
  vendor_response_at: string | null;
  created_at: string;
}

export type EventVendorInvitationStatus = "invited" | "offer_submitted" | "accepted" | "declined" | "withdrawn";

// Only the event fields this app's Invitations/Events screens actually show
// — a slimmer mirror of the web app's Event type, same pattern as Vendor
// above being a slimmer mirror of the web's.
export interface EventLite {
  id: string;
  title_ar: string;
  title_en: string;
  cover_image: string | null;
  venue_name: string | null;
  venue_city: string;
  starts_at: string;
  ends_at: string;
  category: string;
}

// A slimmer mirror of the web app's Party type — only what the
// Invitations/Events screens show for a party-based invitation
// (migration 032: a host inviting vendors from the Plan-a-Party wizard's
// Suppliers step, same mechanism as an organizer inviting vendors to a
// regular event, just pointed at a party instead).
export interface PartyLite {
  id: string;
  title: string;
  cover_image: string | null;
  location_name: string | null;
  starts_at: string;
  ends_at: string | null;
}

// Exactly one of event_id / party_id is set, never both (migration 032)
// — exactly one of `events` / `parties` below comes back populated to
// match. Screens read whichever is present.
export interface EventVendorInvitation {
  id: string;
  event_id: string | null;
  party_id: string | null;
  vendor_id: string;
  category: string | null;
  message: string | null;
  status: EventVendorInvitationStatus;
  offer_amount: number | null;
  offer_currency: string | null;
  offer_message: string | null;
  offer_submitted_at: string | null;
  responded_at: string | null;
  created_at: string;
  events?: EventLite | null;
  parties?: PartyLite | null;
}

export interface Review {
  id: string;
  user_id: string;
  vendor_id: string | null;
  rating: number;
  comment_ar: string | null;
  comment_en: string | null;
  created_at: string;
  vendor_response: string | null;
  vendor_response_at: string | null;
  profiles?: { full_name: string | null } | null;
}

// Mirrors the web app's `notifications` table (migration 026) — same
// row shape there and here, since both read/write the same table.
export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
}
