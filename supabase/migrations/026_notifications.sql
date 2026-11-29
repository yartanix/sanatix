-- In-app notifications (Fahoood, Nov 29 2026): the previous patch
-- (migration 025 + the push wiring in vendors/[id]/inquiries,
-- vendor/inquiries/[id], api/reviews) only reaches someone on a native
-- mobile app with push permission granted — a web-only user, or a mobile
-- user who declined the permission prompt, gets nothing at all today.
-- This adds a persisted, in-app notification feed so the same events
-- (new inquiry, vendor replied, new review, favorite-event reminder) are
-- always visible somewhere, regardless of push permission or platform.
--
-- Deliberately simple: no realtime subscription wired up in this patch
-- (that's a natural follow-up, not a blocker — the bell polls on an
-- interval same as most of this app's other "new X" badges, e.g. the
-- vendor dashboard's new-inquiries count).

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;

-- A user can only ever see/mark-read their own notifications. There is no
-- insert policy for authenticated/anon at all — the only way a row gets
-- created is through create_notification() below (SECURITY DEFINER) or
-- the service-role client, same as every other "the recipient isn't the
-- caller" case in this codebase (push_tokens lookups, RSVP host alerts).
create policy notifications_select_own
  on public.notifications
  for select
  using (user_id = auth.uid());

create policy notifications_update_own
  on public.notifications
  for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- SECURITY DEFINER so it can insert a notification for a DIFFERENT user
-- than the caller (vendor gets notified about someone else's inquiry) —
-- but that is exactly why it must NOT be callable by anon/authenticated:
-- unlike recalc_vendor_rating or the trigger functions (which only ever
-- act on rows the caller already touched), this one lets whoever can call
-- it write an arbitrary title/body to ANY user_id's notification feed —
-- a direct phishing/spam vector if left open the way this project's other
-- SECURITY DEFINER RPCs intentionally are. Only src/lib/notifications/
-- notify-user.ts's service-role client calls this, so EXECUTE is revoked
-- from anon/authenticated right after creation.
create or replace function public.create_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_data jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  insert into public.notifications (user_id, type, title, body, data)
  values (p_user_id, p_type, p_title, p_body, p_data)
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.create_notification(uuid, text, text, text, jsonb) from public, anon, authenticated;

-- Lets a signed-in user mark all of their own unread notifications read in
-- one round trip, instead of the client looping a per-row UPDATE.
-- SECURITY INVOKER (not DEFINER): notifications_update_own already lets a
-- user update their own rows, so this needs no elevated privilege — it's
-- a convenience batch, not a new access grant.
create or replace function public.mark_all_notifications_read()
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.notifications
  set read_at = now()
  where user_id = auth.uid() and read_at is null;
end;
$$;
