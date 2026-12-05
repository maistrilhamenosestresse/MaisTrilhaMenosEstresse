begin;
create table if not exists public.nivi_contract_confirmations (
 invite_id uuid primary key references public.contract_signing_invites(id) on delete cascade,
 recipient text not null check (recipient ~ '^55[0-9]{10,11}$'),
 signed_at timestamptz not null,
 created_at timestamptz not null default now(),
 next_attempt_at timestamptz not null default now(),
 attempts integer not null default 0,
 state text not null default 'pending' check (state in ('pending','sending','accepted','retry','rejected','uncertain')),
 provider_id text,
 error_code text,
 claimed_at timestamptz
);
alter table public.nivi_contract_confirmations enable row level security;
revoke all on public.nivi_contract_confirmations from public, anon, authenticated;
grant select, insert, update on public.nivi_contract_confirmations to service_role;
create index if not exists nivi_contract_confirmations_due on public.nivi_contract_confirmations(next_attempt_at) where state in ('pending','retry');
create or replace function public.nivi_claim_contract_confirmation(p_id uuid)
returns setof public.nivi_contract_confirmations
language sql security invoker set search_path = public as $$
 update public.nivi_contract_confirmations
 set state='sending', attempts=attempts+1, claimed_at=now()
 where invite_id=p_id and state in ('pending','retry') and next_attempt_at<=now() and attempts<14
 returning *;
$$;
revoke all on function public.nivi_claim_contract_confirmation(uuid) from public, anon, authenticated;
grant execute on function public.nivi_claim_contract_confirmation(uuid) to service_role;
commit;