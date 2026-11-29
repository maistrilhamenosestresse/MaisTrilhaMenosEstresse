begin;
alter table public.corrida_score_events drop constraint if exists corrida_score_events_event_kind_check;
alter table public.corrida_score_events add constraint corrida_score_events_event_kind_check check(event_kind in ('referral_join','message','trip_completed','referral_purchase'));
create table if not exists public.corrida_group_interactions(
 group_jid text not null, message_id text not null, participant_jid text not null, phone_e164 text, kind text not null check(kind in ('message','reaction')),
 occurred_at timestamptz not null, primary key(group_jid,message_id)
);
alter table public.corrida_group_interactions enable row level security;
revoke all on public.corrida_group_interactions from public,anon,authenticated;
grant select,insert,update on public.corrida_group_interactions to service_role;
create index if not exists corrida_interactions_phone_idx on public.corrida_group_interactions(phone_e164,occurred_at);

create or replace function public.corrida_monitor_member(p_group text,p_jid text,p_phone text,p_action text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_phone text; v_client uuid; v_comp uuid; v_candidates integer; v_award boolean;
begin
 if p_group !~ '^[0-9]+@g[.]us$' or p_jid !~ '^[0-9]+@(s[.]whatsapp[.]net|lid)$' or p_action not in ('add','remove') then return false; end if;
 perform pg_advisory_xact_lock(hashtext('corrida-group:'||p_group));
 if p_phone ~ '^55[1-9][0-9]{9,10}$' then
   select count(*),(array_agg(c.id))[1],min(public.corrida_normalize_phone(c.phone)) into v_candidates,v_client,v_phone
   from public.clients c where public.corrida_normalize_phone(c.phone) in (p_phone,case when length(p_phone)=12 then left(p_phone,4)||'9'||substring(p_phone,5) when length(p_phone)=13 and substring(p_phone,5,1)='9' then left(p_phone,4)||substring(p_phone,6) else p_phone end);
   if v_candidates<>1 then v_client:=null; v_phone:=p_phone; end if;
   select id into v_comp from public.corrida_competitors where client_id=v_client and phone_e164=v_phone;
   p_jid:=v_phone||'@s.whatsapp.net';
 else
   select phone_e164,client_id,corrida_competitor_id into v_phone,v_client,v_comp from public.ai_group_participants where group_jid=p_group and participant_jid=p_jid;
 end if;
 if v_phone is not null and v_client is null then
   -- Unmatched/ambiguous numbers are recorded but cannot score an indication.
   insert into public.ai_group_participants(group_jid,participant_jid,phone_e164,membership_state,group_joined_at,group_left_at)
   values(p_group,p_jid,v_phone,case when p_action='add' then 'active' else 'left' end,case when p_action='add' then now() end,case when p_action='remove' then now() end)
   on conflict(group_jid,participant_jid) do update set membership_state=excluded.membership_state,phone_e164=excluded.phone_e164,group_joined_at=case when p_action='add' and ai_group_participants.membership_state is distinct from 'active' then now() else ai_group_participants.group_joined_at end,group_left_at=excluded.group_left_at,client_id=null,corrida_competitor_id=null;
   return false;
 end if;
 v_award:=public.corrida_group_membership(p_group,p_jid,v_phone,p_action);
 update public.ai_group_participants set client_id=v_client,corrida_competitor_id=v_comp where group_jid=p_group and participant_jid=p_jid;
 return v_award;
end $$;

create or replace function public.corrida_monitor_interaction(p_group text,p_jid text,p_phone text,p_message text,p_kind text,p_at timestamptz)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_jid text; v_phone text; v_comp uuid; v_inserted boolean; v_awarded boolean;
begin
 if p_group !~ '^[0-9]+@g[.]us$' or p_jid !~ '^[0-9]+@(s[.]whatsapp[.]net|lid)$' or p_message is null or length(p_message) not between 3 and 256 or p_kind not in ('message','reaction') or p_at is null or p_at>now()+interval '5 minutes' or p_at<now()-interval '7 days' then return false; end if;
 perform pg_advisory_xact_lock(hashtext('corrida-group:'||p_group));
 -- A genuine message proves presence; preserve idempotency before changing membership.
 if exists(select 1 from public.corrida_group_interactions where group_jid=p_group and message_id=p_message) then return false; end if;
 -- Record the observed member and link a unique matching client.
 perform public.corrida_monitor_member(p_group,p_jid,p_phone,'add');
 select a.participant_jid,a.phone_e164,a.corrida_competitor_id into v_jid,v_phone,v_comp
 from public.ai_group_participants a where a.group_jid=p_group and (a.participant_jid=p_jid or (p_phone is not null and a.phone_e164 in (p_phone,case when length(p_phone)=12 then left(p_phone,4)||'9'||substring(p_phone,5) when length(p_phone)=13 and substring(p_phone,5,1)='9' then left(p_phone,4)||substring(p_phone,6) else p_phone end)))
 order by (a.client_id is not null) desc,(a.participant_jid=p_jid) desc limit 1;
 if v_jid is null then return false; end if;
 insert into public.corrida_group_interactions(group_jid,message_id,participant_jid,phone_e164,kind,occurred_at) values(p_group,p_message,v_jid,v_phone,p_kind,p_at) on conflict do nothing;
 v_inserted:=found;
 if not v_inserted then return false; end if;
 update public.ai_group_participants set message_count=message_count+case when p_kind='message' then 1 else 0 end,reaction_count=reaction_count+case when p_kind='reaction' then 1 else 0 end,last_seen_at=greatest(last_seen_at,p_at),last_message_excerpt=null where group_jid=p_group and participant_jid=v_jid;
 if v_comp is null or not exists(select 1 from public.corrida_competitors c where c.id=v_comp and c.terms_accepted_at<=p_at and c.client_id is not null) then return false; end if;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 values(v_comp,'message','wa:'||p_group||':'||p_message,1,jsonb_build_object('group',p_group,'kind',p_kind),p_at) on conflict(source_key) do nothing;
 return found;
end $$;

create or replace function public.corrida_award_message(p_phone_e164 text,p_group_jid text,p_message_id text)
returns boolean language sql security definer set search_path=public as $$
 select public.corrida_monitor_interaction(p_group_jid,p_phone_e164||'@s.whatsapp.net',p_phone_e164,p_message_id,'message',now());
$$;

create or replace function public.corrida_sync_referral_sales(p_payment text default null)
returns integer language plpgsql security definer set search_path=public as $$
declare v_count integer;
begin
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 select distinct i.competitor_id,'referral_purchase','ref-sale:'||r.id::text,10,jsonb_build_object('reservation_id',r.id,'invite_id',i.id,'agenda_id',r.agenda_id),e.occurred_at
 from public.corrida_invites i
 join public.corrida_competitors c on c.id=i.invitee_competitor_id and c.client_id is not null
 join public.corrida_competitors ref on ref.id=i.competitor_id and ref.terms_accepted_at is not null and ref.client_id is distinct from c.client_id
 join public.reservas r on r.client_id=c.client_id and r.status_pagamento='pago' and r.created_at>=i.created_at
 join public.ai_operational_events e on e.source='checkout' and e.event_type='purchase.completed' and e.external_id=r.nsu_transacao and e.metadata->'reservationIds' ? r.id::text
 where i.status='confirmed' and (p_payment is null or e.external_id=p_payment)
 on conflict(source_key) do nothing;
 get diagnostics v_count=row_count;
 return v_count;
end $$;
create or replace function public.corrida_purchase_event_trigger()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.source='checkout' and new.event_type='purchase.completed' and new.external_id is not null then perform public.corrida_sync_referral_sales(new.external_id); end if;
 return new;
end $$;
drop trigger if exists corrida_purchase_event_trigger on public.ai_operational_events;
create trigger corrida_purchase_event_trigger after insert or update of metadata on public.ai_operational_events for each row execute function public.corrida_purchase_event_trigger();

create or replace function public.corrida_private_summary(p_client uuid)
returns jsonb language sql stable security definer set search_path=public as $$
 with totals as (select c.id,c.client_id,coalesce(sum(s.points),0) points from public.corrida_competitors c left join public.corrida_score_events s on s.competitor_id=c.id where c.client_id is not null and c.terms_accepted_at is not null group by c.id,c.client_id),
 ranks as (select *,rank() over(order by points desc) position,count(*) over() total from totals)
 select coalesce((select jsonb_build_object('registered',true,'position',r.position,'total',r.total,'points',r.points,
 'confirmed',(select count(*) from public.corrida_invites where competitor_id=r.id and status='confirmed'),
 'pending',(select count(*) from public.corrida_invites where competitor_id=r.id and status='pending'),
 'interactions',(select count(*) from public.corrida_score_events where competitor_id=r.id and event_kind='message'),
 'referredPurchases',(select count(*) from public.corrida_score_events where competitor_id=r.id and event_kind='referral_purchase')) from ranks r where r.client_id=p_client),'{"registered":false}'::jsonb);
$$;
revoke all on function public.corrida_monitor_member(text,text,text,text),public.corrida_monitor_interaction(text,text,text,text,text,timestamptz),public.corrida_sync_referral_sales(text),public.corrida_purchase_event_trigger(),public.corrida_private_summary(uuid) from public,anon,authenticated;
grant execute on function public.corrida_monitor_member(text,text,text,text),public.corrida_monitor_interaction(text,text,text,text,text,timestamptz),public.corrida_sync_referral_sales(text),public.corrida_private_summary(uuid) to service_role;
select public.corrida_sync_referral_sales(null);
notify pgrst,'reload schema';
commit;
