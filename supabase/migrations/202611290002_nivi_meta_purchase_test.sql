begin;
create table if not exists public.nivi_meta_purchase_test (
 event_key text primary key check (event_key ~ '^[0-9a-f]{64}$'),
 sender_key text not null check (sender_key ~ '^[0-9a-f]{64}$'),
 ciphertext text not null,
 state text not null default 'pending' check (state in ('pending','processing','accepted','rejected','uncertain')),
 created_at timestamptz not null default now(),
 claimed_at timestamptz,
 processed_at timestamptz,
 provider_message_id text,
 delivery_status text,
 delivery_code text
);
alter table public.nivi_meta_purchase_test enable row level security;
revoke all on public.nivi_meta_purchase_test from public, anon, authenticated;
grant select,insert,update,delete on public.nivi_meta_purchase_test to service_role;
create index if not exists nivi_meta_purchase_test_pending on public.nivi_meta_purchase_test(sender_key,created_at) where state='pending';
create index if not exists nivi_meta_purchase_test_receipt on public.nivi_meta_purchase_test(provider_message_id) where provider_message_id is not null;
notify pgrst, 'reload schema';
commit;
