-- ============================================================
-- SANATIX — Migration 040
-- Phase 1 of the WhatsApp integration roadmap (see the strategy
-- doc delivered alongside this migration): lets a guest RSVP by
-- tapping a quick-reply button on the WhatsApp invite/reminder
-- template (migration 011/015's sendPartyInvite flow), instead of
-- only through the web RSVP link.
--
-- How the correlation works: Meta's Cloud API returns a message id
-- ("wamid") for every template send. We store that id on the guest
-- row the moment it's sent. When the guest later taps a quick-reply
-- button, Meta's inbound webhook includes `context.id` — the wamid
-- of the message being replied to — so the webhook handler can look
-- the guest back up by that id alone, no token needed in the reply.
--
-- This does NOT require a new template per se for plain delivery
-- status tracking, but IS how a future buttons-enabled template
-- (`WHATSAPP_TEMPLATE_INVITE_INTERACTIVE`, approved separately in
-- Meta Business Manager — business step, not code) gets wired back
-- to the right guest row once that template exists.
-- ============================================================

alter table party_guests
  add column if not exists whatsapp_message_id text;

-- Not unique: Meta's sandbox/test sends can in principle reuse ids
-- across accounts, and a guest may be sent more than one message
-- (invite, then reminder) across their lifetime — the webhook always
-- wants "most recently sent message for this wamid", and an index
-- (not a constraint) is all that's needed for the lookup to be fast.
create index if not exists party_guests_whatsapp_message_id_idx
  on party_guests (whatsapp_message_id)
  where whatsapp_message_id is not null;

-- Applies a WhatsApp quick-reply RSVP by correlating on the message
-- id Meta's webhook hands back in `context.id`, not a token — the
-- inbound webhook is already authenticated at the HTTP layer (App
-- Secret signature check in the route handler), so this function
-- doesn't need its own token gate, but it DOES validate the status
-- value exactly like submit_rsvp does, and is SECURITY DEFINER so it
-- can be called from the webhook's server-side client regardless of
-- RLS. EXECUTE is revoked from anon/authenticated — same reasoning
-- as create_notification (migration 026): only a trusted server-side
-- caller should ever invoke this, never an end user directly.
create or replace function apply_whatsapp_rsvp(p_whatsapp_message_id text, p_status text)
returns table (
  party_guest_id uuid,
  party_id       uuid,
  guest_name     text,
  host_id        uuid,
  party_title    text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('yes', 'no', 'maybe') then
    raise exception 'invalid rsvp status: %', p_status;
  end if;

  return query
  update party_guests g
  set rsvp_status  = p_status,
      responded_at = now()
  from parties p
  where g.party_id = p.id
    and g.whatsapp_message_id = p_whatsapp_message_id
  returning g.id, g.party_id, g.name, p.host_id, p.title;
end;
$$;

revoke execute on function apply_whatsapp_rsvp(text, text) from public, anon, authenticated;
