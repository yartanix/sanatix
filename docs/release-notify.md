# Notifying testers of a new release

Whenever a production build of either mobile app is submitted to Google
Play's closed testing track, CI automatically calls
`POST /api/internal/notify-testers` to email (and, where possible,
WhatsApp/push) everyone on that app's tester list, asking them to update
and keep testing. See `.github/workflows/mobile-ci.yml` and
`mobile-supplier-ci.yml` (the "Notify testers" step) and
`src/lib/testers/notify-testers.ts` for how it works.

## One-time setup

Two secrets need to exist, with the **same value** in both places (it's
just a shared secret the CI step uses to authenticate to the API route):

1. Vercel project settings → Environment Variables → add
   `TESTER_NOTIFY_SECRET` (any long random string — e.g. generate one
   with `openssl rand -hex 32`).
2. GitHub → `yartanix/sanatix` → Settings → Secrets and variables →
   Actions → add `TESTER_NOTIFY_SECRET` with the exact same value.

Without both of these set, the CI step will still run but the API route
returns a 401/500 and nothing gets sent — check the GitHub Actions log for
the "Notify testers" step if reminders stop going out.

WhatsApp reminders additionally need a Meta Business Manager template
named `sanatix_version_update` (two body variables: app name, version) to
be submitted and approved once — until then, WhatsApp sends are silently
skipped (same fail-closed behavior as every other WhatsApp send in this
codebase) and only email (plus push, for testers who are also registered
app users) goes out.

## Adding a tester

There's no admin UI for this yet — add testers directly via the Supabase
SQL Editor:

```sql
insert into app_testers (app, email, name, phone)
values ('sanatix', 'tester@example.com', 'Jane Doe', '+9665XXXXXXXX')
on conflict (app, email) do update
  set name = excluded.name, phone = excluded.phone;
```

- `app` is `'sanatix'` or `'sanatix-supplier'` — add a separate row per
  app for someone testing both.
- `phone` is optional — include it (in E.164 format, e.g. `+9665...`) to
  also get them WhatsApp reminders once the template above is approved.
- To link a tester to their in-app push notifications (if they're also a
  real Sanatix user), add `user_id` set to their `profiles.id`:

```sql
insert into app_testers (app, email, name, phone, user_id)
values ('sanatix', 'tester@example.com', 'Jane Doe', '+9665XXXXXXXX',
        (select id from profiles where phone = '+9665XXXXXXXX'))
on conflict (app, email) do update
  set name = excluded.name, phone = excluded.phone, user_id = excluded.user_id;
```

## Testing it manually

To send a reminder without waiting for a real release:

```bash
curl -X POST https://sanatix.net/api/internal/notify-testers \
  -H "Authorization: Bearer <TESTER_NOTIFY_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"app": "sanatix", "version": "1.2.3"}'
```

It returns a JSON summary of how many testers were found and how many
emails/WhatsApp messages/push notifications actually sent, skipped, or
failed.
