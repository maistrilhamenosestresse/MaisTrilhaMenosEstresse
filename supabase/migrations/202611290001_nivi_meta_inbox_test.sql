-- Isolated Cloud API inbox; no existing production tables changed.
begin;
create table if not exists public.nivi_meta_inbox_test (
 event_key text primary key check (event_key ~ '^[0-9a-f]{64}$'),
 phone_number_id text not null check (phone_number_id ~ '^[0-9]+$'),
 sender_key text not null check (sender_key ~ '^[0-9a-f]{64}$'),
 ciphertext text not null,
 state text not null default 'pending' check (state in ('pending','processing','accepted','failed','rejected','uncertain','ignored')),
 received_at timestamptz not null default now(),
 claimed_at timestamptz,
 processed_at timestamptz,
 provider_message_id text,
 delivery_status text,
 delivery_code text
);
alter table public.nivi_meta_inbox_test enable row level security;
revoke all on public.nivi_meta_inbox_test from public, anon, authenticated;
grant select, insert, update, delete on public.nivi_meta_inbox_test to service_role;
create index if not exists nivi_meta_inbox_test_pending_idx on public.nivi_meta_inbox_test(received_at) where state='pending';
create unique index if not exists nivi_meta_inbox_test_processing_idx on public.nivi_meta_inbox_test(sender_key) where state='processing';
create index if not exists nivi_meta_inbox_test_receipt_idx on public.nivi_meta_inbox_test(provider_message_id) where provider_message_id is not null;
create or replace function public.nivi_meta_claim_test()
returns setof public.nivi_meta_inbox_test
language sql security definer set search_path=public
as $$
 with candidate as (
 select x.event_key from public.nivi_meta_inbox_test x
 where x.state='pending' and not exists(select 1 from public.nivi_meta_inbox_test y where y.sender_key=x.sender_key and y.state='processing')
 order by x.received_at,x.event_key limit 1 for update skip locked
 )
 update public.nivi_meta_inbox_test x set state='processing',claimed_at=now()
 from candidate where x.event_key=candidate.event_key returning x.*;
$$;
revoke all on function public.nivi_meta_claim_test() from public,anon,authenticated;
grant execute on function public.nivi_meta_claim_test() to service_role;
notify pgrst,'reload schema';
commit;
