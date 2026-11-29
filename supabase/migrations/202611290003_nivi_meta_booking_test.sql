begin;
create table if not exists public.nivi_meta_booking_test (
 sender_key text primary key check(sender_key ~ '^[0-9a-f]{64}$'),
 ciphertext text not null,
 expires_at timestamptz not null
);
create table if not exists public.nivi_meta_booking_receipts_test (
 batch_id uuid primary key,
 client_id uuid not null,
 ciphertext text not null,
 created_at timestamptz not null default now()
);
alter table public.nivi_meta_booking_test enable row level security;
alter table public.nivi_meta_booking_receipts_test enable row level security;
revoke all on public.nivi_meta_booking_test,public.nivi_meta_booking_receipts_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_meta_booking_test,public.nivi_meta_booking_receipts_test to service_role;
notify pgrst,'reload schema';
commit;
