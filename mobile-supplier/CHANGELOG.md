# Sanatix Supplier — release log

Dated entries for every OTA update / build shipped to testers, so it's clear
what's live without digging through git history or the EAS dashboard.

## 2026-12-04 — OTA update, runtime 1.0.0, channel `production`

Added:
- **Invitations tab**: browse invitations to bid on an event, submit or
  withdraw a priced offer, decline outright.
- **Events tab**: events you're confirmed for, split into Ongoing & Upcoming
  / Past, with "Add to calendar" on upcoming ones.
- Dashboard: open-invitations badge + quick links to both new tabs.

Shipped as a pure JS/OTA update (no native module changes, no native version
bump — `app.json`'s `version` stays `1.0.0` so this reaches every tester's
existing install immediately without a new store build).
