alter table public.corrida_score_events drop constraint corrida_score_events_event_kind_check;
alter table public.corrida_score_events add constraint corrida_score_events_event_kind_check check(event_kind in ('referral_registration','referral_join','message','trip_completed','referral_purchase','purchase'));
create or replace function public.corrida_award_registration() returns trigger language plpgsql security definer set search_path to 'public' as $fn$
begin
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 select new.competitor_id,'referral_registration','registration:'||new.id::text,10,jsonb_build_object('invite_id',new.id),new.created_at
 from public.corrida_competitors r join public.corrida_competitors cc on cc.id=new.invitee_competitor_id join public.clients c on c.id=cc.client_id
 where r.id=new.competitor_id and r.terms_accepted_at is not null and r.client_id is distinct from cc.client_id and r.phone_e164<>new.phone_e164 and cc.phone_e164=new.phone_e164 and public.corrida_normalize_phone(c.phone)=new.phone_e164 and c.accepted_terms_at is not null
 and (select count(*) from public.clients x where public.corrida_normalize_phone(x.phone)=new.phone_e164)=1
 on conflict(source_key) do nothing;
 return new;
end $fn$;
revoke all on function public.corrida_award_registration() from public,anon,authenticated;
create trigger corrida_award_registration after insert on public.corrida_invites for each row execute function public.corrida_award_registration();
CREATE OR REPLACE FUNCTION public.corrida_register_referral(p_ref text, p_client_id uuid, p_name text, p_phone text, p_group text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ref public.corrida_competitors%rowtype; v_new uuid; v_invite uuid;
begin
 if p_ref !~ '^[A-Z0-9]{8,16}$' or p_phone !~ '^55[1-9][0-9]{9,10}$' or p_group !~ '^[0-9]+@g[.]us$' or length(trim(p_name)) not between 2 and 100 then return 'invalid_ref'; end if;
 perform pg_advisory_xact_lock(hashtext('corrida-phone:'||p_phone));
 if not exists(select 1 from public.clients c where c.id=p_client_id and public.corrida_normalize_phone(c.phone)=p_phone and c.accepted_terms_at is not null) then return 'invalid_client'; end if;
 if exists(select 1 from public.clients c where c.id<>p_client_id and public.corrida_normalize_phone(c.phone)=p_phone) then return 'already_registered'; end if;
 select * into v_ref from public.corrida_competitors where referral_code=p_ref and terms_accepted_at is not null and client_id is not null;
 if v_ref.id is null or v_ref.phone_e164=p_phone or v_ref.client_id=p_client_id then return 'invalid_referrer'; end if;
 if exists(select 1 from public.corrida_competitors where phone_e164=p_phone or client_id=p_client_id) or exists(select 1 from public.corrida_invites where phone_e164=p_phone) then return 'already_registered'; end if;

 insert into public.corrida_competitors(name,phone_e164,client_id,referral_code,referral_link_created_at)
 values(trim(p_name),p_phone,p_client_id,upper(left(replace(gen_random_uuid()::text,'-',''),14)),now()) returning id into v_new;
 insert into public.corrida_invites(competitor_id,invitee_competitor_id,phone_e164,group_jid,link_created_at)
 values(v_ref.id,v_new,p_phone,p_group,now()) returning id into v_invite;
 insert into public.corrida_audit_log(event_type,competitor_id,invite_id,details)
 values('referral_registered',v_ref.id,v_invite,jsonb_build_object('invitee_competitor_id',v_new,'source','new_client_registration'));
 return 'pending_group_join';
end $function$
;
CREATE OR REPLACE FUNCTION public.corrida_confirm_join(p_group_jid text, p_phone_e164 text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_invite uuid; v_ref uuid;
begin
 perform pg_advisory_xact_lock(hashtext('corrida-phone:'||p_phone_e164));
 if not exists(select 1 from public.ai_group_participants where group_jid=p_group_jid and phone_e164=p_phone_e164 and membership_state='active') then return false; end if;
 update public.corrida_invites set joined_at=coalesce(joined_at,now()) where group_jid=p_group_jid and phone_e164=p_phone_e164 and status='pending';
 update public.corrida_invites i set status='confirmed',confirmed_at=now()
 where i.group_jid=p_group_jid and i.phone_e164=p_phone_e164 and i.status='pending' and i.joined_at is not null
 and exists(select 1 from public.corrida_competitors r where r.id=i.competitor_id and r.phone_e164<>i.phone_e164 and r.client_id is not null and r.terms_accepted_at is not null)
 and exists(select 1 from public.corrida_competitors c where c.id=i.invitee_competitor_id and c.phone_e164=i.phone_e164 and c.client_id is not null)
 returning i.id,i.competitor_id into v_invite,v_ref;
 if v_invite is null then return false; end if;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details) values(v_ref,'referral_join','join:'||v_invite::text,10,jsonb_build_object('invite_id',v_invite,'group',p_group_jid)) on conflict(source_key) do nothing;
 insert into public.corrida_audit_log(event_type,competitor_id,invite_id,details) values('group_join_confirmed',v_ref,v_invite,jsonb_build_object('group_jid',p_group_jid));
 return true;
end $function$
;
CREATE OR REPLACE FUNCTION public.corrida_sync_referral_sales(p_payment text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_count integer;
begin
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 select distinct on (coalesce(r.checkout_batch_id,r.id),r.agenda_id)
 i.competitor_id,'referral_purchase','ref-sale:'||coalesce(r.checkout_batch_id,r.id)::text||':'||r.agenda_id::text,10,
 jsonb_build_object('reservation_id',r.id,'invite_id',i.id,'agenda_id',r.agenda_id,'checkout_batch_id',r.checkout_batch_id),e.occurred_at
 from public.corrida_invites i
 join public.corrida_competitors c on c.id=i.invitee_competitor_id and c.client_id is not null
 join public.corrida_competitors ref on ref.id=i.competitor_id and ref.terms_accepted_at is not null and ref.client_id is distinct from c.client_id
 join public.reservas r on coalesce(r.checkout_owner_id,r.client_id)=c.client_id and r.status_pagamento='pago' and r.created_at>=i.created_at
 join public.ai_operational_events e on e.source='checkout' and e.event_type='purchase.completed' and e.external_id is not null and e.metadata->'reservationIds' ? r.id::text
 where i.status in ('pending','confirmed') and e.occurred_at>=i.created_at and (p_payment is null or e.external_id=p_payment)
 and not exists(select 1 from public.corrida_score_events old where old.source_key='ref-sale:'||r.id::text)
 order by coalesce(r.checkout_batch_id,r.id),r.agenda_id,e.occurred_at,r.id
 on conflict(source_key) do nothing;
 get diagnostics v_count=row_count;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 select distinct on (c.id,coalesce(r.checkout_batch_id,r.id),r.agenda_id) c.id,'purchase','purchase:'||c.id::text||':'||coalesce(r.checkout_batch_id,r.id)::text||':'||r.agenda_id::text,10,jsonb_build_object('reservation_id',r.id,'agenda_id',r.agenda_id),e.occurred_at
 from public.corrida_competitors c
 join public.reservas r on coalesce(r.checkout_owner_id,r.client_id)=c.client_id and r.status_pagamento='pago'
 join public.ai_operational_events e on e.source='checkout' and e.event_type='purchase.completed' and e.external_id is not null and e.metadata->'reservationIds' ? r.id::text
 where c.terms_accepted_at is not null and e.occurred_at>=c.terms_accepted_at and (p_payment is null or e.external_id=p_payment)
 order by c.id,coalesce(r.checkout_batch_id,r.id),r.agenda_id,e.occurred_at,r.id
 on conflict(source_key) do nothing;
 return v_count;
end $function$
;
insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details,occurred_at)
 select i.competitor_id,'referral_registration','registration:'||i.id::text,10,jsonb_build_object('invite_id',i.id,'backfill',true),i.created_at
 from public.corrida_invites i join public.corrida_competitors r on r.id=i.competitor_id join public.corrida_competitors cc on cc.id=i.invitee_competitor_id join public.clients c on c.id=cc.client_id
 where r.terms_accepted_at is not null and r.client_id is distinct from cc.client_id and r.phone_e164<>i.phone_e164 and cc.phone_e164=i.phone_e164 and public.corrida_normalize_phone(c.phone)=i.phone_e164 and c.accepted_terms_at is not null
 and (select count(*) from public.clients x where public.corrida_normalize_phone(x.phone)=i.phone_e164)=1
 on conflict(source_key) do nothing;
select public.corrida_sync_referral_sales(null);
