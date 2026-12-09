-- ============================================================
-- SANATIX — Migration 034
-- Fixes delete_my_account() (migration 020): it already clears
-- bookings/contributions/reviews before deleting auth.users, but
-- three more tables reference a user via profiles(id) with no
-- ON DELETE rule and NOT NULL columns -- messages.sender_id,
-- event_invites.invited_by, reports.reporter_id -- so any account
-- that ever sent a message, invited someone to an event, or filed a
-- report could not actually delete itself; the whole call would
-- fail on an FK violation partway through the cascade.
--
-- Same approach as the existing cleanup: delete the caller's own
-- rows in those tables first, then proceed exactly as before.
-- ============================================================

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  if exists (
       select 1
       from bookings b
       join events e on e.id = b.event_id
       where e.organizer_id = uid
         and b.user_id <> uid
         and b.status <> 'cancelled'
     )
     or exists (
       select 1
       from contributions c
       join campaigns g on g.id = c.campaign_id
       where g.organizer_id = uid
         and c.user_id <> uid
     )
  then
    raise exception 'ACCOUNT_HAS_ACTIVE_COMMITMENTS'
      using errcode = 'P0001',
            hint = 'Other people hold bookings or contributions on this account''s events or campaigns.';
  end if;

  delete from reviews where user_id = uid;
  delete from contributions where user_id = uid;
  delete from bookings
   where user_id = uid
      or event_id in (select id from events where organizer_id = uid);

  -- Added by migration 034: these three have no ON DELETE rule and are
  -- NOT NULL, so they must be cleared explicitly or the auth.users
  -- delete below fails on an FK violation.
  delete from messages where sender_id = uid;
  delete from event_invites where invited_by = uid;
  delete from reports where reporter_id = uid;

  delete from auth.users where id = uid;
end;
$function$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;
