-- Apply only to verified development/homologation DB after backup.
create unique index if not exists corrida_one_competitor_per_client on public.corrida_competitors(client_id) where client_id is not null;
alter table public.ai_group_participants
 add column if not exists membership_state text check(membership_state in ('active','left')),
 add column if not exists group_joined_at timestamptz,
 add column if not exists group_left_at timestamptz,
 add column if not exists phone_e164 text,
 add column if not exists client_id uuid references public.clients(id) on delete set null,
 add column if not exists corrida_competitor_id uuid references public.corrida_competitors(id) on delete set null;

create or replace function public.corrida_normalize_phone(p_value text)
returns text language sql immutable set search_path=public as $$
 select case when length(digits) in (10,11) then '55'||digits else digits end
 from (select regexp_replace(coalesce(p_value,''),'[^0-9]','','g') digits) s
$$;

create or replace function public.corrida_register_referral(p_ref text,p_client_id uuid,p_name text,p_phone text,p_group text)
returns text language plpgsql security definer set search_path=public as $$
declare v_ref public.corrida_competitors%rowtype; v_new uuid; v_invite uuid;
begin
 if p_ref !~ '^[A-Z0-9]{8,16}$' or p_phone !~ '^55[1-9][0-9]{9,10}$' or p_group !~ '^[0-9]+@g[.]us$' or length(trim(p_name)) not between 2 and 100 then return 'invalid_ref'; end if;
 perform pg_advisory_xact_lock(hashtext('corrida-phone:'||p_phone));
 if not exists(select 1 from public.clients c where c.id=p_client_id and public.corrida_normalize_phone(c.phone)=p_phone and c.accepted_terms_at is not null) then return 'invalid_client'; end if;
 if exists(select 1 from public.clients c where c.id<>p_client_id and public.corrida_normalize_phone(c.phone)=p_phone) then return 'already_registered'; end if;
 select * into v_ref from public.corrida_competitors where referral_code=p_ref and terms_accepted_at is not null and client_id is not null;
 if v_ref.id is null or v_ref.phone_e164=p_phone or v_ref.client_id=p_client_id then return 'invalid_referrer'; end if;
 if exists(select 1 from public.corrida_competitors where phone_e164=p_phone or client_id=p_client_id) or exists(select 1 from public.corrida_invites where phone_e164=p_phone) then return 'already_registered'; end if;
 if exists(select 1 from public.ai_group_participants where group_jid=p_group and phone_e164=p_phone and membership_state in ('active','left')) then return 'already_group_member'; end if;
 insert into public.corrida_competitors(name,phone_e164,client_id,referral_code,referral_link_created_at)
 values(trim(p_name),p_phone,p_client_id,upper(left(replace(gen_random_uuid()::text,'-',''),14)),now()) returning id into v_new;
 insert into public.corrida_invites(competitor_id,invitee_competitor_id,phone_e164,group_jid,link_created_at)
 values(v_ref.id,v_new,p_phone,p_group,now()) returning id into v_invite;
 insert into public.corrida_audit_log(event_type,competitor_id,invite_id,details)
 values('referral_registered',v_ref.id,v_invite,jsonb_build_object('invitee_competitor_id',v_new,'source','new_client_registration'));
 return 'pending_group_join';
end $$;

create or replace function public.corrida_confirm_join(p_group_jid text,p_phone_e164 text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_invite uuid; v_ref uuid;
begin
 perform pg_advisory_xact_lock(hashtext('corrida-phone:'||p_phone_e164));
 if not exists(select 1 from public.ai_group_participants where group_jid=p_group_jid and phone_e164=p_phone_e164 and membership_state='active') then return false; end if;
 update public.corrida_invites set joined_at=coalesce(joined_at,now()) where group_jid=p_group_jid and phone_e164=p_phone_e164 and status='pending';
 update public.corrida_invites i set status='confirmed',confirmed_at=now()
 where i.group_jid=p_group_jid and i.phone_e164=p_phone_e164 and i.status='pending' and i.joined_at is not null
 and exists(select 1 from public.corrida_competitors r where r.id=i.competitor_id and r.phone_e164<>i.phone_e164 and r.client_id is not null and r.terms_accepted_at is not null)
 and exists(select 1 from public.corrida_competitors c where c.id=i.invitee_competitor_id and c.phone_e164=i.phone_e164 and c.client_id is not null and c.terms_accepted_at is not null)
 returning i.id,i.competitor_id into v_invite,v_ref;
 if v_invite is null then return false; end if;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details) values(v_ref,'referral_join','join:'||v_invite::text,10,jsonb_build_object('invite_id',v_invite,'group',p_group_jid)) on conflict(source_key) do nothing;
 insert into public.corrida_audit_log(event_type,competitor_id,invite_id,details) values('group_join_confirmed',v_ref,v_invite,jsonb_build_object('group_jid',p_group_jid));
 return true;
end $$;

create or replace function public.corrida_accept_rules(p_client_id uuid,p_phone text,p_name text)
returns text language plpgsql security definer set search_path=public as $$
declare v_comp public.corrida_competitors%rowtype; v_group text;
begin
 if p_phone !~ '^55[1-9][0-9]{9,10}$' or length(trim(p_name)) not between 2 and 100 then raise exception 'invalid participant'; end if;
 perform pg_advisory_xact_lock(hashtext('corrida-phone:'||p_phone));
 if not exists(select 1 from public.clients where id=p_client_id and public.corrida_normalize_phone(phone)=p_phone and accepted_terms_at is not null) then raise exception 'invalid client'; end if;
 if exists(select 1 from public.clients where id<>p_client_id and public.corrida_normalize_phone(phone)=p_phone) then raise exception 'phone conflict'; end if;
 select * into v_comp from public.corrida_competitors where phone_e164=p_phone;
 if v_comp.id is not null and v_comp.client_id is distinct from p_client_id then raise exception 'phone conflict'; end if;
 if v_comp.id is null then
   insert into public.corrida_competitors(name,phone_e164,client_id,referral_code,terms_accepted_at,referral_link_created_at)
   values(trim(p_name),p_phone,p_client_id,upper(left(replace(gen_random_uuid()::text,'-',''),14)),now(),now()) returning * into v_comp;
   insert into public.corrida_audit_log(event_type,competitor_id,details) values('competitor_registered',v_comp.id,jsonb_build_object('source','authenticated_client'));
 elsif v_comp.terms_accepted_at is null then
   update public.corrida_competitors set terms_accepted_at=now() where id=v_comp.id;
   insert into public.corrida_audit_log(event_type,competitor_id,details) values('race_terms_accepted',v_comp.id,'{}'::jsonb);
 end if;
 update public.ai_group_participants set client_id=p_client_id,corrida_competitor_id=v_comp.id where phone_e164=p_phone;
 for v_group in select group_jid from public.corrida_invites where invitee_competitor_id=v_comp.id and status='pending' and joined_at is not null loop
   perform public.corrida_confirm_join(v_group,p_phone);
 end loop;
 return v_comp.referral_code;
end $$;

create or replace function public.corrida_group_membership(p_group text,p_jid text,p_phone text,p_action text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_client uuid; v_comp uuid;
begin
 if p_group !~ '^[0-9]+@g[.]us$' or p_jid !~ '^[0-9]+@(s[.]whatsapp[.]net|lid)$' or p_action not in ('add','remove') then return false; end if;
 if p_phone is not null then
  if p_phone !~ '^55[1-9][0-9]{9,10}$' or p_jid<>(p_phone||'@s.whatsapp.net') then return false; end if;
  perform pg_advisory_xact_lock(hashtext('corrida-phone:'||p_phone));
  select c.id,c.client_id into v_comp,v_client from public.corrida_competitors c where c.phone_e164=p_phone;
 end if;
 insert into public.ai_group_participants(group_jid,participant_jid,membership_state,group_joined_at,group_left_at,phone_e164,client_id,corrida_competitor_id)
 values(p_group,p_jid,case when p_action='add' then 'active' else 'left' end,case when p_action='add' then now() end,case when p_action='remove' then now() end,p_phone,v_client,v_comp)
 on conflict(group_jid,participant_jid) do update set
 membership_state=excluded.membership_state,
 group_joined_at=case when p_action='add' then case when ai_group_participants.membership_state='active' then coalesce(ai_group_participants.group_joined_at,now()) else now() end else ai_group_participants.group_joined_at end,
 group_left_at=case when p_action='remove' then now() else null end,
 phone_e164=coalesce(excluded.phone_e164,ai_group_participants.phone_e164),
 client_id=coalesce(excluded.client_id,ai_group_participants.client_id),
 corrida_competitor_id=coalesce(excluded.corrida_competitor_id,ai_group_participants.corrida_competitor_id);
 if p_phone is null then return false; end if;
 if p_action='remove' then
  update public.corrida_invites set joined_at=null where group_jid=p_group and phone_e164=p_phone and status='pending';
  return false;
 end if;
 return public.corrida_confirm_join(p_group,p_phone);
end $$;

create or replace function public.corrida_award_message(p_phone_e164 text,p_group_jid text,p_message_id text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_count integer;
begin
 if p_message_id is null or length(p_message_id) not between 3 and 256 or p_phone_e164 !~ '^55[1-9][0-9]{9,10}$' or p_group_jid !~ '^[0-9]+@g[.]us$' then return false; end if;
 select id into v_id from public.corrida_competitors where phone_e164=p_phone_e164 and terms_accepted_at is not null and client_id is not null;
 if v_id is null then return false; end if;
 perform pg_advisory_xact_lock(hashtext(v_id::text||':message:'||((now() at time zone 'America/Sao_Paulo')::date)::text));
 select count(*) into v_count from public.corrida_score_events where competitor_id=v_id and event_kind='message' and (occurred_at at time zone 'America/Sao_Paulo')::date=(now() at time zone 'America/Sao_Paulo')::date;
 if v_count>=5 then return false; end if;
 insert into public.corrida_score_events(competitor_id,event_kind,source_key,points,details) values(v_id,'message','wa:'||p_group_jid||':'||p_message_id,1,jsonb_build_object('group',p_group_jid)) on conflict(source_key) do nothing;
 return found;
end $$;

create or replace function public.corrida_referral_purchase_summary(p_competitor_id uuid)
returns integer language sql stable security definer set search_path=public as $$
 select count(distinct r.id)::integer
 from public.corrida_invites i join public.corrida_competitors c on c.id=i.invitee_competitor_id join public.reservas r on r.client_id=c.client_id
 where i.competitor_id=p_competitor_id and i.status='confirmed' and r.status_pagamento='pago' and r.created_at>=i.created_at and r.nsu_transacao is not null
 and exists(select 1 from public.ai_operational_events e where e.source='checkout' and e.event_type='purchase.completed' and e.external_id=r.nsu_transacao and e.metadata->'reservationIds' ? r.id::text)
$$;

revoke all on function public.corrida_normalize_phone(text) from public,anon,authenticated;
revoke all on function public.corrida_register_referral(text,uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.corrida_accept_rules(uuid,text,text) from public,anon,authenticated;
revoke all on function public.corrida_group_membership(text,text,text,text) from public,anon,authenticated;
revoke all on function public.corrida_confirm_join(text,text) from public,anon,authenticated;
revoke all on function public.corrida_award_message(text,text,text) from public,anon,authenticated;
revoke all on function public.corrida_referral_purchase_summary(uuid) from public,anon,authenticated;
grant execute on function public.corrida_register_referral(text,uuid,text,text,text) to service_role;
grant execute on function public.corrida_accept_rules(uuid,text,text) to service_role;
grant execute on function public.corrida_group_membership(text,text,text,text) to service_role;
grant execute on function public.corrida_confirm_join(text,text) to service_role;
grant execute on function public.corrida_award_message(text,text,text) to service_role;
grant execute on function public.corrida_referral_purchase_summary(uuid) to service_role;