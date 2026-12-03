-- ============================================================
-- SANATIX — Migration 030
-- Supplier app request (Fahoood, Dec 2026): "supplier app shall browse
-- invitations received for events he's qualified to submit an offer,
-- and also see ongoing and past events he participated in."
--
-- This is a genuinely new concept, distinct from two things that
-- already exist and are easy to confuse it with:
--   - vendor_inquiries (migration 016) is a guest-facing "contact this
--     vendor" form — no event is involved, and the vendor never
--     submits a priced offer back.
--   - event_invites (schema.sql) lets an organizer invite a *Sanatix
--     user attendee* to an event (messaging/group-chat access, no
--     ticket) — nothing to do with vendors or bidding.
-- Here an organizer invites a specific vendor to bid on their event;
-- the vendor submits (or withdraws) a priced offer; the organizer
-- accepts or declines it. Acceptance is what "participated in this
-- event" means for the new supplier-app Events tab.
--
-- Same posture as migration 026 (notifications): no direct insert/
-- update RLS policies on the table at all. Every state transition is
-- a narrow SECURITY DEFINER RPC that checks exactly who's allowed to
-- make exactly that transition, so there's no column-level escape
-- hatch to reason about (the sanatix-architect standing checklist
-- item) — the RPCs themselves are the column-level boundary. Only
-- SELECT is a plain RLS policy, since reading your own side of an
-- invitation is unconditional and has no state-transition logic.
-- ============================================================

create table if not exists event_vendor_invitations (
  id                 uuid primary key default gen_random_uuid(),
  event_id           uuid not null references events(id) on delete cascade,
  vendor_id          uuid not null references vendors(id) on delete cascade,
  invited_by         uuid not null references profiles(id) on delete cascade,
  category           text,
  message            text,
  status             text not null default 'invited'
                        check (status in ('invited', 'offer_submitted', 'accepted', 'declined', 'withdrawn')),
  offer_amount       numeric,
  offer_currency     text check (offer_currency in ('SAR', 'AED', 'KWD', 'QAR')),
  offer_message      text,
  offer_submitted_at timestamptz,
  responded_at       timestamptz,
  created_at         timestamptz not null default now(),
  unique (event_id, vendor_id)
);

create index if not exists idx_event_vendor_invitations_event  on event_vendor_invitations(event_id);
create index if not exists idx_event_vendor_invitations_vendor on event_vendor_invitations(vendor_id, created_at desc);

alter table event_vendor_invitations enable row level security;

-- Each side reads only their own half of the relationship. No insert
-- or update policy exists on purpose (see header) — everything below
-- goes through the RPCs.
drop policy if exists "event_vendor_invitations_select_organizer" on event_vendor_invitations;
create policy "event_vendor_invitations_select_organizer"
  on event_vendor_invitations for select
  using (
    is_admin_user()
    or exists (select 1 from events e where e.id = event_id and e.organizer_id = auth.uid())
  );

drop policy if exists "event_vendor_invitations_select_vendor" on event_vendor_invitations;
create policy "event_vendor_invitations_select_vendor"
  on event_vendor_invitations for select
  using (
    exists (select 1 from vendors v where v.id = vendor_id and v.owner_id = auth.uid())
  );

grant select on event_vendor_invitations to authenticated;

-- A vendor otherwise has no read access to an organizer's own (possibly
-- draft/unpublished) event beyond "events_read_published" — but they
-- need to see the event they've been invited to bid on, whatever its
-- status, to decide whether to submit an offer. Scoped tightly to rows
-- where they hold a live invitation for that exact event.
drop policy if exists "events_read_as_invited_vendor" on events;
create policy "events_read_as_invited_vendor"
  on events for select
  using (
    exists (
      select 1 from event_vendor_invitations evi
      join vendors v on v.id = evi.vendor_id
      where evi.event_id = events.id and v.owner_id = auth.uid()
    )
  );

-- ─── Organizer: send an invitation ──────────────────────────────
create or replace function invite_vendor_to_event(
  p_event_id uuid,
  p_vendor_id uuid,
  p_category text default null,
  p_message text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not exists (select 1 from events where id = p_event_id and organizer_id = auth.uid()) then
    raise exception 'event not found';
  end if;
  if not exists (select 1 from vendors where id = p_vendor_id) then
    raise exception 'vendor not found';
  end if;

  insert into event_vendor_invitations (event_id, vendor_id, invited_by, category, message)
  values (p_event_id, p_vendor_id, auth.uid(), p_category, p_message)
  on conflict (event_id, vendor_id) do nothing
  returning id into v_id;

  if v_id is null then
    raise exception 'this vendor has already been invited to this event';
  end if;

  return v_id;
end;
$$;

revoke all on function invite_vendor_to_event(uuid, uuid, text, text) from public;
grant execute on function invite_vendor_to_event(uuid, uuid, text, text) to authenticated;

-- ─── Vendor: decline an invitation outright ─────────────────────
create or replace function decline_vendor_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update event_vendor_invitations evi
  set status = 'declined', responded_at = now()
  where evi.id = p_invitation_id
    and evi.status = 'invited'
    and exists (select 1 from vendors v where v.id = evi.vendor_id and v.owner_id = auth.uid());

  if not found then
    raise exception 'invitation not found or not awaiting a response';
  end if;
end;
$$;

revoke all on function decline_vendor_invitation(uuid) from public;
grant execute on function decline_vendor_invitation(uuid) to authenticated;

-- ─── Vendor: submit (or revise, before the organizer responds) an offer ──
create or replace function submit_vendor_offer(
  p_invitation_id uuid,
  p_amount numeric,
  p_currency text,
  p_message text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'offer amount must be greater than zero';
  end if;
  if p_currency not in ('SAR', 'AED', 'KWD', 'QAR') then
    raise exception 'unsupported currency';
  end if;

  update event_vendor_invitations evi
  set offer_amount = p_amount,
      offer_currency = p_currency,
      offer_message = p_message,
      offer_submitted_at = now(),
      status = 'offer_submitted'
  where evi.id = p_invitation_id
    and evi.status in ('invited', 'offer_submitted')
    and exists (select 1 from vendors v where v.id = evi.vendor_id and v.owner_id = auth.uid());

  if not found then
    raise exception 'invitation not found or no longer open for an offer';
  end if;
end;
$$;

revoke all on function submit_vendor_offer(uuid, numeric, text, text) from public;
grant execute on function submit_vendor_offer(uuid, numeric, text, text) to authenticated;

-- ─── Vendor: withdraw a submitted offer ─────────────────────────
create or replace function withdraw_vendor_offer(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update event_vendor_invitations evi
  set status = 'withdrawn', responded_at = now()
  where evi.id = p_invitation_id
    and evi.status = 'offer_submitted'
    and exists (select 1 from vendors v where v.id = evi.vendor_id and v.owner_id = auth.uid());

  if not found then
    raise exception 'invitation not found or has no active offer to withdraw';
  end if;
end;
$$;

revoke all on function withdraw_vendor_offer(uuid) from public;
grant execute on function withdraw_vendor_offer(uuid) to authenticated;

-- ─── Organizer: accept or decline a submitted offer ─────────────
create or replace function respond_to_vendor_offer(p_invitation_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_decision not in ('accepted', 'declined') then
    raise exception 'decision must be accepted or declined';
  end if;

  update event_vendor_invitations evi
  set status = p_decision, responded_at = now()
  where evi.id = p_invitation_id
    and evi.status = 'offer_submitted'
    and exists (
      select 1 from events e
      where e.id = evi.event_id and e.organizer_id = auth.uid()
    );

  if not found then
    raise exception 'invitation not found or has no pending offer';
  end if;
end;
$$;

revoke all on function respond_to_vendor_offer(uuid, text) from public;
grant execute on function respond_to_vendor_offer(uuid, text) to authenticated;
