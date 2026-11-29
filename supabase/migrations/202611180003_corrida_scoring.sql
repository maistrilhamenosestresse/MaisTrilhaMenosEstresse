-- Scoring: verified join referral 10; active messages 1 each capped at 5/day; completed trip 30.
create table if not exists public.corrida_score_events(
 id bigint generated always as identity primary key,
 competitor_id uuid not null references public.corrida_competitors(id),
 event_kind text not null check(event_kind in ('referral_join','message','trip_completed')),
 source_key text not null unique,
 points integer not null check(points in (1,10,30)),
 details jsonb not null default '{}'::jsonb,
 occurred_at timestamptz not null default now()
);
create index if not exists corrida_score_by_competitor on public.corrida_score_events(competitor_id,occurred_at);
alter table public.corrida_score_events enable row level security;
revoke all on public.corrida_score_events from anon,authenticated;
create or replace function public.corrida_award_message(p_phone_e164 text,p_group_jid text,p_message_id text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_count integer;
begin
 if p_message_id is null or length(p_message_id)<3 or p_phone_e164 !~ '^55[1-9][0-9]{9,10}$' then return false; end if;
 select id into v_id from public.corrida_competitors where phone_e164=p_phone_e164;
 if v_id is null then return false; end if;
 perform pg_advisory_xact_lock(hashtext(v_id::text||':message:'||((now() at time zone 'America/Sao_Paulo')::date)::text));
 select count(*) into v_count from public.corrida_score_events
 where competitor_id=v_id and event_kind='message' and (occurred_at at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date;
 if v_count>=5 then return false; end if;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details)
 values(v_id,'message','wa:'||p_group_jid||':'||p_message_id,1,jsonb_build_object('group',p_group_jid))
 on conflict(source_key) do nothing;
 return found;
end $$;
revoke all on function public.corrida_award_message(text,text,text) from public,anon,authenticated;
grant execute on function public.corrida_award_message(text,text,text) to service_role;
create or replace function public.corrida_confirm_join(p_group_jid text,p_phone_e164 text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_id uuid;v_competitor uuid;
begin
 update public.corrida_invites set status='confirmed',confirmed_at=now(),joined_at=now()
 where group_jid=p_group_jid and phone_e164=p_phone_e164 and status='pending'
 and exists(select 1 from public.corrida_competitors c where c.id=competitor_id and c.phone_e164<>p_phone_e164)
 returning id,competitor_id into v_id,v_competitor;
 if v_id is null then return false; end if;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details)
 values(v_competitor,'referral_join','join:'||v_id::text,10,jsonb_build_object('invite_id',v_id,'group',p_group_jid)) on conflict do nothing;
 insert into public.corrida_audit_log(event_type,competitor_id,invite_id,details)
 values('group_join_confirmed',v_competitor,v_id,jsonb_build_object('group_jid',p_group_jid));
 return true;
end $$;
revoke all on function public.corrida_confirm_join(text,text) from public,anon,authenticated;
grant execute on function public.corrida_confirm_join(text,text) to service_role;
