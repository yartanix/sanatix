-- ============================================================
-- SANATIX — Migration 033
-- Adds the missing "generic public share link" journey the host
-- asked for: anyone with this one link can view the event details
-- and decide whether to RSVP — no door-staff code, and no need
-- for the host to have pre-added that specific person as a named
-- guest first (that's the existing get_rsvp_details/submit_rsvp
-- per-guest-token flow from migration 011/015, left untouched).
--
-- This is deliberately a THIRD, separate bearer token from the two
-- that already exist on `parties`:
--   - door_pass_token (migration 015) -- door-staff check-in only,
--     can mark a guest checked in but can never list or read guest
--     details, and was never meant to be shared with attendees.
--   - a guest's own rsvp_token (migration 011) -- requires the host
--     to have already added that guest by name.
--   - share_token (this migration) -- public, party-level, read-only
--     preview (no guest list, no entry code) plus a narrow write path
--     that only ever creates ONE NEW guest row for the person using
--     the link. It can never read or modify an existing guest's row.
-- ============================================================

alter table parties add column if not exists share_token uuid not null default gen_random_uuid();
create unique index if not exists parties_share_token_idx on parties(share_token);
-- ─── Public preview: party details only, no guest list ─────────
-- security definer so it can read across RLS, but the returned shape
-- deliberately excludes entry_code and any individual guest row --
-- only an aggregate "how many have said yes" count, which is safe to
-- show publicly (same idea as an event listing's attendee count).
create or replace function get_party_share_preview(token uuid)
returns table (
    party_id        uuid,
    title           text,
    starts_at       timestamptz,
    ends_at         timestamptz,
    location_name   text,
    location_address text,
    notes           text,
    cover_image     text,
    template_accent text,
    allow_plus_ones boolean,
    custom_question text,
    yes_count       int
  )
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.title, p.starts_at, p.ends_at, p.location_name, p.location_address,
         p.notes, p.cover_image,
         coalesce(t.accent_color, '#C8973A'),
         p.allow_plus_ones, p.custom_question,
         (select count(*)::int from party_guests g where g.party_id = p.id and g.rsvp_status = 'yes')
  from parties p
  left join invitation_templates t on t.id = p.template_id
  where p.share_token = token
$$;

grant execute on function get_party_share_preview(uuid) to anon, authenticated;

-- ─── Public write: create ONE new guest row via the share link ──
-- Mirrors submit_rsvp's validation, but instead of updating an
-- existing row matched by a guest's own token, it inserts a brand
-- new party_guests row for whoever just opened the public link and
-- typed their name in. Returns that new row's own rsvp_token so the
-- caller can hand the person straight into the existing, fully-built
-- per-guest RSVP page (plus-ones, custom question, QR/entry code)
-- for anything they do after this first response.
create or replace function rsvp_via_share_link(
    token uuid,
    guest_name text,
    guest_phone text default null,
    new_status text default 'yes',
    new_guest_count int default 1,
    new_custom_answer text default null
  )
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_party_id uuid;
  new_token uuid;
begin
  if new_status not in ('yes', 'no', 'maybe') then
    raise exception 'invalid rsvp status: %', new_status;
  end if;

  if guest_name is null or length(trim(guest_name)) = 0 then
    raise exception 'guest name is required';
  end if;

  select id into target_party_id from parties where share_token = token;
  if target_party_id is null then
    raise exception 'invalid share link';
  end if;

  insert into party_guests (
        party_id, name, phone, rsvp_status, guest_count, custom_answer, responded_at
      )
  values (
        target_party_id,
        trim(guest_name),
        nullif(trim(coalesce(guest_phone, '')), ''),
        new_status,
        greatest(1, least(20, coalesce(new_guest_count, 1))),
        new_custom_answer,
        now()
      )
  returning rsvp_token into new_token;

  return new_token;
end;
$$;

grant execute on function rsvp_via_share_link(uuid, text, text, text, int, text) to anon, authenticated;
