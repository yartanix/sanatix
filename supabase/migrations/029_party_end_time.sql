-- Events can run longer than an instant: the "organize an event" journey
-- now asks for an end time, not just a start, so a party needs somewhere
-- to put it. Nullable because every party created before this migration
-- (and anyone who skips the field) has none — downstream consumers
-- (ics/.ics export, Google Calendar link) already default to start+3h
-- when ends_at is absent, so this is purely additive.
alter table parties add column if not exists ends_at timestamptz;

-- ─── get_rsvp_details: also return ends_at ──────────────────────
-- Recreated (not just `create or replace`) because the return type is
-- changing, same pattern migration 015 used for this same function.
drop function if exists get_rsvp_details(uuid);

create function get_rsvp_details(token uuid)
returns table (
  party_id           uuid,
  title              text,
  starts_at          timestamptz,
  ends_at            timestamptz,
  location_name      text,
  location_address   text,
  notes              text,
  cover_image        text,
  guest_name         text,
  guest_rsvp_status  text,
  guest_count        int,
  allow_plus_ones    boolean,
  custom_question    text,
  custom_answer      text,
  require_entry_code boolean,
  entry_code         text,
  template_accent    text,
  checked_in_at      timestamptz
)
language sql
security definer
set search_path = public
stable
as $$
  select p.id, p.title, p.starts_at, p.ends_at, p.location_name, p.location_address, p.notes, p.cover_image,
         g.name, g.rsvp_status, g.guest_count,
         p.allow_plus_ones, p.custom_question, g.custom_answer,
         p.require_entry_code,
         case when g.rsvp_status = 'yes' then p.entry_code else null end,
         coalesce(t.accent_color, '#C8973A'),
         g.checked_in_at
  from party_guests g
  join parties p on p.id = g.party_id
  left join invitation_templates t on t.id = p.template_id
  where g.rsvp_token = token
$$;

grant execute on function get_rsvp_details(uuid) to anon, authenticated;
