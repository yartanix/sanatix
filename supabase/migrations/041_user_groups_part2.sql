-- 041: user groups part 2 — membership management + batch invites
--
-- Builds on the tables/RPCs already applied directly to production as
-- "user_groups_part1_tables", "ensure_group_conversation_fn" and
-- "conversations_group_idx_widen" (see supabase migration history; no local
-- .sql file was committed for those at the time, so this migration assumes
-- user_groups, user_group_members, and the group-kind conversations support
-- already exist).
--
-- All writes to user_groups / user_group_members go through SECURITY
-- DEFINER RPCs (no direct INSERT/UPDATE/DELETE policies on those tables),
-- consistent with the project's standing rule that RLS is the real
-- boundary and must be reasoned about at the column level.

-- Owner removes a member from their group.
create or replace function public.remove_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  me uuid := auth.uid();
  owner uuid;
  conv_id uuid;
begin
  if me is null then
    raise exception 'must be signed in';
  end if;

  select owner_id into owner from user_groups where id = p_group_id;
  if owner is null then
    raise exception 'group not found';
  end if;
  if owner <> me then
    raise exception 'only the group owner can remove members';
  end if;
  if p_user_id = me then
    raise exception 'owner cannot remove themself; delete the group instead';
  end if;

  delete from user_group_members where group_id = p_group_id and user_id = p_user_id;
  if not found then
    raise exception 'member not found in this group';
  end if;

  select id into conv_id from conversations where kind = 'group' and source_id = p_group_id;
  if conv_id is not null then
    delete from conversation_participants where conversation_id = conv_id and user_id = p_user_id;
  end if;
end;
$$;

-- A member leaves a group voluntarily. The owner cannot leave — they must
-- delete the group (delete_user_group) instead, since every group needs an
-- owner.
create or replace function public.leave_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  me uuid := auth.uid();
  owner uuid;
  conv_id uuid;
begin
  if me is null then
    raise exception 'must be signed in';
  end if;

  select owner_id into owner from user_groups where id = p_group_id;
  if owner is null then
    raise exception 'group not found';
  end if;
  if owner = me then
    raise exception 'the owner cannot leave the group; delete it instead';
  end if;

  update user_group_members
  set status = 'left', responded_at = now()
  where group_id = p_group_id and user_id = me and status = 'accepted';

  if not found then
    raise exception 'not an accepted member of this group';
  end if;

  select id into conv_id from conversations where kind = 'group' and source_id = p_group_id;
  if conv_id is not null then
    delete from conversation_participants where conversation_id = conv_id and user_id = me;
  end if;
end;
$$;

-- Owner deletes the whole group. The group's chat conversation and message
-- history are kept (same as event/party group conversations, which have no
-- FK to their source row either) but its participant list is cleared so
-- former members no longer see it. user_group_members rows cascade-delete
-- via their FK to user_groups.
create or replace function public.delete_user_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  me uuid := auth.uid();
  conv_id uuid;
begin
  if not exists (select 1 from user_groups where id = p_group_id and owner_id = me) then
    raise exception 'group not found or you are not the owner';
  end if;

  select id into conv_id from conversations where kind = 'group' and source_id = p_group_id;
  if conv_id is not null then
    delete from conversation_participants where conversation_id = conv_id;
  end if;

  delete from user_groups where id = p_group_id;
end;
$$;

-- Batch-invite every accepted member of a group to an event. Caller must be
-- both the event's organizer and a member (owner or accepted) of the group.
create or replace function public.batch_invite_group_to_event(p_group_id uuid, p_event_id uuid)
returns int
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  me uuid := auth.uid();
  is_organizer boolean;
  is_member boolean;
  invited_count int := 0;
  rec record;
  event_title text;
  inviter_name text;
begin
  if me is null then
    raise exception 'must be signed in';
  end if;

  select (organizer_id = me), coalesce(title_en, title_ar)
    into is_organizer, event_title
    from events where id = p_event_id;
  if is_organizer is null then
    raise exception 'event not found';
  end if;
  if not is_organizer then
    raise exception 'only the event organizer can batch-invite to this event';
  end if;

  select (owner_id = me) or is_group_member(p_group_id, me) into is_member
    from user_groups where id = p_group_id;
  if is_member is null then
    raise exception 'group not found';
  end if;
  if not is_member then
    raise exception 'you are not a member of this group';
  end if;

  select coalesce(full_name, 'Someone') into inviter_name from profiles where id = me;

  for rec in
    select user_id from user_group_members
    where group_id = p_group_id and status = 'accepted' and user_id <> me
  loop
    insert into event_invites (event_id, invited_user_id, invited_by)
    values (p_event_id, rec.user_id, me)
    on conflict (event_id, invited_user_id) do nothing;

    if found then
      invited_count := invited_count + 1;
      perform create_notification(
        rec.user_id, 'event_invite', 'Event invite',
        inviter_name || ' invited you to ' || coalesce(event_title, 'an event'),
        jsonb_build_object('event_id', p_event_id)
      );
    end if;
  end loop;

  return invited_count;
end;
$$;

-- Batch-invite every accepted member of a group to a party. Caller must be
-- both the party's host and a member (owner or accepted) of the group.
create or replace function public.batch_invite_group_to_party(p_group_id uuid, p_party_id uuid)
returns int
language plpgsql
security definer
set search_path = 'public', 'pg_temp'
as $$
declare
  me uuid := auth.uid();
  is_host boolean;
  is_member boolean;
  invited_count int := 0;
  rec record;
  party_title text;
  inviter_name text;
begin
  if me is null then
    raise exception 'must be signed in';
  end if;

  select (host_id = me), title into is_host, party_title from parties where id = p_party_id;
  if is_host is null then
    raise exception 'party not found';
  end if;
  if not is_host then
    raise exception 'only the party host can batch-invite to this party';
  end if;

  select (owner_id = me) or is_group_member(p_group_id, me) into is_member
    from user_groups where id = p_group_id;
  if is_member is null then
    raise exception 'group not found';
  end if;
  if not is_member then
    raise exception 'you are not a member of this group';
  end if;

  select coalesce(full_name, 'Someone') into inviter_name from profiles where id = me;

  for rec in
    select m.user_id, p.full_name, p.phone
    from user_group_members m
    join profiles p on p.id = m.user_id
    where m.group_id = p_group_id and m.status = 'accepted' and m.user_id <> me
  loop
    if exists (select 1 from party_guests where party_id = p_party_id and user_id = rec.user_id) then
      continue;
    end if;

    insert into party_guests (party_id, name, phone, user_id, invite_channel, invite_status)
    values (p_party_id, coalesce(rec.full_name, 'Guest'), rec.phone, rec.user_id, 'none', 'pending');

    invited_count := invited_count + 1;
    perform create_notification(
      rec.user_id, 'party_invite', 'Party invite',
      inviter_name || ' invited you to ' || coalesce(party_title, 'a party'),
      jsonb_build_object('party_id', p_party_id)
    );
  end loop;

  return invited_count;
end;
$$;
