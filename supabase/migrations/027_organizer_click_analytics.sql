-- Organizer-facing event analytics (Fahoood, Nov 29 2026): the organizer
-- dashboard (src/app/[locale]/(organizer)/organizer/page.tsx) only ever
-- showed event counts (total/published/drafts) — nothing about how an
-- event is actually performing. Two numbers close that gap:
--
-- 1. Bookings per event — already readable today via the existing
--    `bookings_read_as_organizer` policy (migration, ... no RLS change
--    needed here, this migration doesn't touch bookings).
-- 2. Ticket-link clicks per event (`outbound_clicks`, kind =
--    'event_ticket') — today SELECT on this table is admin-only
--    ("admins can read outbound click analytics"). An organizer has no
--    way to see their own events' click-through numbers at all, even
--    though they already see an equivalent reviews/inquiries view for
--    other resources they own. This adds a narrowly-scoped, additive
--    SELECT policy mirroring vendor_inquiries_select_own (migration
--    024_vendor_review_eligibility.sql): an organizer may read an
--    outbound_clicks row only when it points at one of THEIR OWN events.
--    The existing admin policy is untouched.
create policy outbound_clicks_select_own_events
  on public.outbound_clicks
  for select
  using (
    exists (
      select 1 from public.events
      where events.id = outbound_clicks.event_id
        and events.organizer_id = auth.uid()
    )
  );
