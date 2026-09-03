begin;

alter table public.inea_signing_campaigns
  alter column max_signatures set default 19;

alter table public.inea_signing_campaigns
  drop constraint if exists inea_signing_campaigns_max_signatures_check;

alter table public.inea_signing_campaigns
  add constraint inea_signing_campaigns_max_signatures_check
  check (max_signatures between 1 and 19);

commit;
