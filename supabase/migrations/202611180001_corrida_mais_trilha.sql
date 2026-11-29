-- Corrida Mais Trilha: aplicar apenas no banco de desenvolvimento.
create table if not exists public.corrida_competitors (
 id uuid primary key default gen_random_uuid(),
 name text not null check (char_length(name) between 2 and 100),
 phone_e164 text not null unique check (phone_e164 ~ '^55[1-9][0-9]{9,10}$'),
 referral_code text not null unique check (referral_code ~ '^[A-Z0-9]{8,16}$'),
 created_at timestamptz not null default now()
);
create table if not exists public.corrida_invites (
 id uuid primary key default gen_random_uuid(),
 competitor_id uuid not null references public.corrida_competitors(id),
 phone_e164 text not null unique check (phone_e164 ~ '^55[1-9][0-9]{9,10}$'),
 group_jid text not null,
 status text not null default 'pending' check (status in ('pending','confirmed')),
 confirmed_at timestamptz,
 created_at timestamptz not null default now(),
 constraint corrida_one_invite_per_group unique(phone_e164,group_jid)
);
create index if not exists corrida_invites_competitor_idx on public.corrida_invites(competitor_id,status);
alter table public.corrida_competitors enable row level security;
alter table public.corrida_invites enable row level security;
revoke all on public.corrida_competitors, public.corrida_invites from anon, authenticated;
create or replace function public.corrida_confirm_join(p_group_jid text,p_phone_e164 text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_count integer;
begin
 update public.corrida_invites set status='confirmed', confirmed_at=now()
 where group_jid=p_group_jid and phone_e164=p_phone_e164 and status='pending'
 and exists (select 1 from public.corrida_competitors c where c.id=competitor_id and c.phone_e164<>p_phone_e164);
 get diagnostics v_count=row_count;
 return v_count>0;
end $$;
revoke all on function public.corrida_confirm_join(text,text) from public,anon,authenticated;
grant execute on function public.corrida_confirm_join(text,text) to service_role;
