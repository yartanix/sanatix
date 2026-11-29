-- Favorited-event reminders (Fahoood, Nov 29 2026): re-engagement growth
-- feature. Today a "favorite" (migration/table `favorites`) is a pure dead
-- end — nothing ever follows up with the user before the event happens,
-- so a saved event with no immediate booking is very likely just
-- forgotten. This closes that gap the same way `party_reminders`
-- (src/app/api/cron/party-reminders/route.ts) already does for parties:
-- a daily cron sweep pushes a "starting tomorrow" nudge, via the existing
-- Expo push infra (migration 012, `push_tokens`), to anyone who favorited
-- that event and has a registered device.
--
-- reminder_sent_at mirrors party_guests.last_reminder_sent_at — same
-- "send at most once" guard, same reason: a retried/duplicated cron run
-- must never double-notify.
alter table public.favorites
  add column if not exists reminder_sent_at timestamptz;

comment on column public.favorites.reminder_sent_at is
  'Set once the "event starts tomorrow" push reminder has been sent for this favorite. Null = not yet sent.';
