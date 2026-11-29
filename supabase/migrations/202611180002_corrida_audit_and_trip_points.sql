-- Complemento local: corrida 2027, auditoria e pontuação.
alter table public.corrida_competitors add column if not exists client_id uuid;
alter table public.corrida_competitors add column if not exists terms_accepted_at timestamptz;
alter table public.corrida_competitors add column if not exists referral_link_created_at timestamptz;
alter table public.corrida_invites add column if not exists invitee_competitor_id uuid references public.corrida_competitors(id);
alter table public.corrida_invites add column if not exists joined_at timestamptz;
alter table public.corrida_invites add column if not exists link_created_at timestamptz;
create table if not exists public.corrida_audit_log (
 id bigint generated always as identity primary key,
 event_type text not null,
 competitor_id uuid references public.corrida_competitors(id),
 invite_id uuid references public.corrida_invites(id),
 details jsonb not null default '{}'::jsonb,
 occurred_at timestamptz not null default now()
);
create table if not exists public.corrida_trip_points (
 id uuid primary key default gen_random_uuid(),
 invite_id uuid not null unique references public.corrida_invites(id),
 booking_id text not null unique,
 points integer not null default 1 check(points=1),
 verified_at timestamptz not null default now()
);
create index if not exists corrida_audit_occurred_idx on public.corrida_audit_log(occurred_at desc);
alter table public.corrida_audit_log enable row level security;
alter table public.corrida_trip_points enable row level security;
revoke all on public.corrida_audit_log, public.corrida_trip_points from anon,authenticated;
create or replace function public.corrida_confirm_join(p_group_jid text,p_phone_e164 text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_competitor uuid;
begin
 update public.corrida_invites set status='confirmed',confirmed_at=now(),joined_at=now()
 where group_jid=p_group_jid and phone_e164=p_phone_e164 and status='pending'
 and exists (select 1 from public.corrida_competitors c where c.id=competitor_id and c.phone_e164<>p_phone_e164)
 returning id,competitor_id into v_id,v_competitor;
 if v_id is null then return false; end if;
 insert into public.corrida_audit_log(event_type,competitor_id,invite_id,details)
 values('group_join_confirmed',v_competitor,v_id,jsonb_build_object('group_jid',p_group_jid));
 return true;
end $$;
revoke all on function public.corrida_confirm_join(text,text) from public,anon,authenticated;
grant execute on function public.corrida_confirm_join(text,text) to service_role;
