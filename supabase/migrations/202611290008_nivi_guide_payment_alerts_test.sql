begin;
create table if not exists public.nivi_guide_payment_alerts_test(
 event_key text primary key,recipient_key text not null,ciphertext text not null,
 state text not null default 'pending' check(state in ('pending','processing','accepted','rejected','uncertain')),
 provider_message_id text,created_at timestamptz not null default now(),processed_at timestamptz
);
alter table public.nivi_guide_payment_alerts_test enable row level security;
revoke all on public.nivi_guide_payment_alerts_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_guide_payment_alerts_test to service_role;
create index if not exists nivi_guide_payment_alerts_pending_idx on public.nivi_guide_payment_alerts_test(recipient_key,created_at) where state='pending';
notify pgrst,'reload schema';
commit;
