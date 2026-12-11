// Mirrors the shapes in the web app's src/types/index.ts (Party,
// PartyGuest, plus the organizer-facing Event/Ticket/Attendee/Campaign
// shapes merged in from the now-retired mobile-organizer app) — kept
// as a separate copy since this is a standalone Expo project, not
// sharing a build pipeline with the Next.js app.

export type RsvpStatus = "pending" | "yes" | "no" | "maybe";
export type InviteChannel = "none" | "whatsapp" | "sms";
export type InviteStatus = "pending" | "sent" | "delivered" | "read" | "failed";  /* Mirrors the web app's RsvpDetails/PartySharePreview (src/types/index.ts) — the exact shape returned by the public, no-auth get_rsvp_details / get_party_share_preview RPCs (called through /api/rsvp/[token] and /api/invite/[token] on sanatix.net, the same routes the web app's /rsvp/[token] and /invite/[token] pages use). A guest never needs a Supabase session for either screen — the token in the URL is the credential, so these two app/rsvp and app/invite screens talk to the plain REST API directly instead of the supabase client. */ export interface RsvpDetails {   party_id: string;   title: string;   starts_at: string;   ends_at: string | null;   location_name: string | null;   location_address: string | null;   notes: string | null;   cover_image: string | null;   guest_name: string;   guest_rsvp_status: RsvpStatus;   guest_count: number;   allow_plus_ones: boolean;   custom_question: string | null;   custom_answer: string | null;   require_entry_code: boolean;   entry_code: string | null;   template_accent: string;   checked_in_at: string | null; }  export interface PartySharePreview {   party_id: string;   title: string;   starts_at: string;   ends_at: string | null;   location_name: string | null;   location_address: string | null;   notes: string | null;   cover_image: string | null;   template_accent: string;   allow_plus_ones: boolean;   custom_question: string | null;   yes_count: number; }

export type EventStatus = "draft" | "published" | "cancelled" | "completed";
export type TicketStatus = "available" | "sold_out" | "reserved";
export type BookingStatus = "pending" | "confirmed" | "cancelled" | "refunded";
export type CampaignStatus = "active" | "funded" | "expired" | "cancelled";

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  role: "customer" | "supplier" | "organizer" | "admin" | "influencer";
}

export interface SanatixEvent {
  id: string;
  organizer_id: string;
  title_ar: string;
  title_en: string;
  description_ar: string | null;
  description_en: string | null;
  cover_image: string | null;
  venue_name: string | null;
  venue_city: string;
  starts_at: string;
  ends_at: string;
  status: EventStatus;
  is_free: boolean;
  category: string;
  created_at: string;
}

export interface TicketType {
  id: string;
  event_id: string;
  name_ar: string;
  name_en: string;
  price: number;
  currency: string;
  total_quantity: number;
  sold_quantity: number;
  status: TicketStatus;
}

// A booking row as the booking's own owner sees it (schema.sql) — the
// attendee-facing counterpart to `Attendee`, which is the organizer's
// view of the same table joined with the attendee's profile.
export interface Booking {
  id: string;
  user_id: string;
  ticket_type_id: string;
  event_id: string;
  quantity: number;
  total_amount: number;
  currency: string;
  status: BookingStatus;
  qr_code: string | null;
  payment_ref: string | null;
  created_at: string;
}

export interface Attendee {
  id: string;
  quantity: number;
  total_amount: number;
  currency: string;
  status: BookingStatus;
  qr_code: string | null;
  checked_in_at: string | null;
  created_at: string;
  profiles: { full_name: string | null; phone: string | null } | null;
  ticket_types: { name_ar: string; name_en: string } | null;
}

export interface CrowdfundingCampaign {
  id: string;
  organizer_id: string;
  event_id: string | null;
  title_ar: string;
  title_en: string;
  description_ar: string | null;
  description_en: string | null;
  cover_image: string | null;
  goal_amount: number;
  raised_amount: number;
  currency: string;
  deadline: string;
  status: CampaignStatus;
  backer_count: number;
  created_at: string;
}

export interface Party {
  id: string;
  host_id: string;
  title: string;
  starts_at: string;
  location_name: string | null;
  location_address: string | null;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  cover_image: string | null;
  created_at: string;
  allow_plus_ones: boolean;
  custom_question: string | null;
  require_entry_code: boolean;
  auto_send_channel: InviteChannel;
  door_pass_token: string;
}

export interface PartyGuest {
  id: string;
  party_id: string;
  name: string;
  phone: string | null;
  rsvp_token: string;
  rsvp_status: RsvpStatus;
  guest_count: number;
  responded_at: string | null;
  created_at: string;
  invite_channel: InviteChannel;
  invite_status: InviteStatus;
  custom_answer: string | null;
  checked_in_at: string | null;
  /** Set once this guest is linked to an actual Sanatix account -- see
   * the matching comment on the web app's PartyGuest type. */
  user_id: string | null;
}

// ─── Community messaging (web migration 021/023) ────────────────────

export interface DirectoryProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  role: Profile["role"];
  created_at: string;
}

export type ConversationKind = "dm" | "event_group" | "party_group";

export interface Conversation {
  id: string;
  kind: ConversationKind;
  source_id: string | null;
  dm_user_a: string | null;
  dm_user_b: string | null;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  image_path: string | null;
  created_at: string;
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
