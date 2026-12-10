-- Adds `affiliate_tagged` to outbound_clicks: whether a "Get tickets"
-- click was sent out carrying a configured affiliate id (see
-- src/lib/monetization/affiliate-tags.ts). Lets /admin/referrals split
-- "clicks earning a commission today" from "clicks that would, once a
-- deal exists" — useful both to track real affiliate revenue once a deal
-- is signed, and as part of the pitch when approaching a platform for one.
--
-- Defaults to false and is backfilled false for existing rows: no
-- affiliate id was configured for any outbound click logged before this
-- migration, so there is nothing to recompute.
alter table outbound_clicks
  add column if not exists affiliate_tagged boolean not null default false;

create index if not exists outbound_clicks_affiliate_tagged_idx
  on outbound_clicks (affiliate_tagged)
  where affiliate_tagged;
