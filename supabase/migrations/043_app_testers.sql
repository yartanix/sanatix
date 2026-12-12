-- 043: app_testers — who to notify when a new build ships
--
-- A simple, developer-maintained list of closed-testing testers per app
-- (Sanatix and Sanatix Supplier are separate Play Console apps under the
-- same developer account, each with their own closed-testing tester list
-- — this table is Sanatix's own copy of "who to reach out to", not a
-- live mirror of Play Console's tester list, since the Play Developer
-- API would need its own OAuth wiring to read that automatically).
--
-- Rows are added directly via SQL for now (no admin UI yet) — see
-- docs/release-notify.md for the exact insert statement to run per
-- tester. email is required (every tester has at least an email, since
-- that's how they're invited to the Play Console closed test); phone and
-- user_id are optional enrichments that unlock the WhatsApp and in-app
-- push channels respectively, on top of the email channel that always
-- fires for every row.
--
-- RLS is enabled with no policies: this table is only ever read/written
-- by the service-role client in /api/internal/notify-testers (see that
-- route for the auth story), consistent with the project's standing rule
-- that RLS is the real security boundary — no policy here means no
-- ordinary authenticated user, including the tester themselves, can read
-- or write this table via REST.

create table if not exists app_testers (
  id uuid primary key default gen_random_uuid(),
  app text not null check (app in ('sanatix', 'sanatix-supplier')),
  email text not null,
  name text,
  phone text,
  user_id uuid references profiles(id) on delete set null,
  added_at timestamptz not null default now(),
  unique (app, email)
);

alter table app_testers enable row level security;

create index if not exists app_testers_app_idx on app_testers(app);
