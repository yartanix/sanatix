-- Invite-a-friend growth loop (Fahoood, Nov 29 2026): a lightweight,
-- payment-free growth feature — every signed-in user gets a personal
-- invite link (src/app/[locale]/(main)/dashboard shows it), and anyone
-- who signs up through it is recorded as referred. No reward/credit
-- system here (that's a monetization decision, out of scope per the
-- standing "no monetization model is coded yet" constraint) — just the
-- attribution data and a "N friends joined via your invite" count, which
-- is itself a meaningful growth signal on its own.
--
-- profiles_read_all already grants SELECT on every column to anyone
-- (qual = true) — so referred_by needs no new RLS policy to be countable
-- client-side; it's exactly as exposed as every other profile column
-- already is.
alter table public.profiles
  add column if not exists referred_by uuid references auth.users(id) on delete set null;

create index if not exists profiles_referred_by_idx on public.profiles (referred_by) where referred_by is not null;

-- handle_new_user() already reads several fields straight out of
-- raw_user_meta_data (full_name, avatar_url, phone, role) — all
-- client-supplied at signup, same trust level as referred_by. The new
-- part here is validating it: a referral code is just the referrer's own
-- user id (src/app/[locale]/(auth)/register/page.tsx reads it from
-- ?ref=<uuid> and passes it through signUp's options.data), so this
-- rejects anything that isn't a real uuid, isn't an existing user, or is
-- the signing-up user referring themselves — storing null rather than
-- erroring the signup on bad input, since this must never be able to
-- block someone from creating an account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  requested_role text := new.raw_user_meta_data->>'role';
  resolved_role  public.user_role;
  referred_by_raw text := new.raw_user_meta_data->>'referred_by';
  resolved_referred_by uuid;
begin
  resolved_role := case
    when requested_role in ('organizer', 'supplier') then requested_role::public.user_role
    else 'customer'::public.user_role
  end;

  if referred_by_raw is not null then
    begin
      resolved_referred_by := referred_by_raw::uuid;
    exception when others then
      resolved_referred_by := null;
    end;
    if resolved_referred_by is not null and (
      resolved_referred_by = new.id
      or not exists (select 1 from auth.users where id = resolved_referred_by)
    ) then
      resolved_referred_by := null;
    end if;
  end if;

  insert into profiles (id, full_name, avatar_url, phone, role, referred_by)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url',
    new.raw_user_meta_data->>'phone',
    resolved_role,
    resolved_referred_by
  );
  return new;
end;
$function$;
