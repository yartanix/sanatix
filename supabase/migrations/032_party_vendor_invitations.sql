-- ============================================================
-- SANATIX — Migration 032
-- Fahoood (Dec 2026): the redesigned "organize an event" (Plan-a-Party)
-- wizard's Suppliers step currently only lets the host *browse* vendor
-- cards — picking one doesn't do anything. The ask: let the host select
-- one or more vendors (or "select all") in a category and actually send
-- them a bid invitation, the same way an organizer already invites
-- vendors to a regular event (migration 030) — so it shows up in the
-- Supplier app's existing Invitations tab.
--
-- Parties are a wholly separate table from events (no FK between them),
-- so event_vendor_invitations is extended to point at *either* an event
-- or a party, never both: event_id becomes nullable, a new nullable
-- party_id is added, and a check constraint enforces exactly one is set.
-- Two partial unique indexes replace the old single unique constraint
-- so "already invited" dedup still works correctly for each side.
-- ============================================================

alter table event_vendor_invitations alter column event_id drop not null;

alter table event_vendor_invitations
  add column if not exists party_id uuid references parties(id) on delete cascade;

alter table event_vendor_invitations
  drop constraint if exists event_vendor_invitations_event_id_vendor_id_key;

alter table event_vendor_invitations
  add constraint event_vendor_invitations_one_target_chk
    check (num_nonnulls(event_id, party_id) = 1);

create unique index if not exists event_vendor_invitations_event_vendor_uq
  on event_vendor_invitations(event_id, vendor_id) where event_id is not null;

create unique index if not exists event_vendor_invitations_party_vendor_uq
  on event_vendor_invitations(party_id, vendor_id) where party_id is not null;

create index if not exists idx_event_vendor_invitations_party on event_vendor_invitations(party_id);

-- ─── Organizer/host select policy: also cover party hosts ───────────
-- Safe against the migration-030/031 style recursion: this only adds a
-- plain-column subquery on `parties` (host_id = auth.uid()), and the
-- *other* direction below goes through a SECURITY DEFINER helper that
-- bypasses RLS internally, exactly like is_invited_vendor_for_event.
drop policy if exists "event_vendor_invitations_select_organizer" on event_vendor_invitations;
create policy "event_vendor_invitations_select_organizer"
  on event_vendor_invitations for select
  using (
    is_admin_user()
    or exists (select 1 from events e where e.id = event_id and e.organizer_id = auth.uid())
    or exists (select 1 from parties p where p.id = party_id and p.host_id = auth.uid())
  );

-- ─── Vendor can read a party they've been invited to bid on ─────────
create or replace function is_invited_vendor_for_party(p_party_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from event_vendor_invitations evi
    join vendors v on v.id = evi.vendor_id
    where evi.party_id = p_party_id and v.owner_id = auth.uid()
  )
$$;

grant execute on function is_invited_vendor_for_party(uuid) to authenticated;

drop policy if exists "parties_read_as_invited_vendor" on parties;
create policy "parties_read_as_invited_vendor"
  on parties for select
  using ( is_invited_vendor_for_party(parties.id) );

-- ─── Host: invite one or more vendors to bid on a party ─────────────
-- Bulk by design (covers both an explicit multi-select and "select
-- all"): the client passes every chosen vendor id in one call, each
-- invited under the same category/message. Vendors already invited to
-- this party are silently skipped (on conflict do nothing) rather than
-- failing the whole batch.
create or replace function invite_vendors_to_party(
  p_party_id uuid,
  p_vendor_ids uuid[],
  p_category text default null,
  p_message text default null
)
returns setof uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vendor_id uuid;
  v_id uuid;
begin
  if not exists (select 1 from parties where id = p_party_id and host_id = auth.uid()) then
    raise exception 'party not found';
  end if;
  if p_vendor_ids is null or array_length(p_vendor_ids, 1) is null then
    raise exception 'no vendors selected';
  end if;

  foreach v_vendor_id in array p_vendor_ids loop
    if exists (select 1 from vendors where id = v_vendor_id) then
      insert into event_vendor_invitations (party_id, vendor_id, invited_by, category, message)
      values (p_party_id, v_vendor_id, auth.uid(), p_category, p_message)
      on conflict (party_id, vendor_id) where party_id is not null do nothing
      returning id into v_id;

      if v_id is not null then
        return next v_id;
      end if;
    end if;
  end loop;

  return;
end;
$$;

revoke all on function invite_vendors_to_party(uuid, uuid[], text, text) from public;
grant execute on function invite_vendors_to_party(uuid, uuid[], text, text) to authenticated;

-- ─── respond_to_vendor_offer: also allow a party host to decide ─────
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
    and (
      exists (select 1 from events e where e.id = evi.event_id and e.organizer_id = auth.uid())
      or exists (select 1 from parties p where p.id = evi.party_id and p.host_id = auth.uid())
    );

  if not found then
    raise exception 'invitation not found or has no pending offer';
  end if;
end;
$$;

revoke all on function respond_to_vendor_offer(uuid, text) from public;
grant execute on function respond_to_vendor_offer(uuid, text) to authenticated;
