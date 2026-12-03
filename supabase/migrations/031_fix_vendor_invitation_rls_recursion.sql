-- ============================================================
-- SANATIX — Migration 031
-- Fixes a real bug in migration 030, caught by CI (pgTAP RLS suite,
-- PR #101): "infinite recursion detected in policy for relation
-- events". events_read_as_invited_vendor (on events) queried
-- event_vendor_invitations directly, which re-triggers THAT table's
-- own RLS -- whose organizer-select policy queries events again,
-- which re-triggers events' RLS (including this same policy), and so
-- on forever. Any query touching events from a non-privileged role
-- was affected, not just vendor-invitation code paths, which is why
-- an unrelated bookings test failed too.
--
-- Fixed the same way migration 021 already fixes this exact shape of
-- cycle for conversation_participants/is_conversation_participant: a
-- STABLE SECURITY DEFINER function run as the table owner bypasses
-- RLS on its own internal query, so it never re-enters
-- event_vendor_invitations' policies and the cycle is broken at this
-- one edge.
-- ============================================================

create or replace function is_invited_vendor_for_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from event_vendor_invitations evi
    join vendors v on v.id = evi.vendor_id
    where evi.event_id = p_event_id and v.owner_id = auth.uid()
  )
$$;

grant execute on function is_invited_vendor_for_event(uuid) to authenticated;

drop policy if exists "events_read_as_invited_vendor" on events;
create policy "events_read_as_invited_vendor"
  on events for select
  using ( is_invited_vendor_for_event(events.id) );
