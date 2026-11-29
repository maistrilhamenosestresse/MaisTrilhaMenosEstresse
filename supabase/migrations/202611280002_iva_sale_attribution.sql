-- Explicit checkout attribution, separate from the existing lead and conversation records.
create table if not exists public.iva_checkout_links (
 id uuid primary key default gen_random_uuid(),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
 lead_id uuid not null references public.iva_commercial_leads(id) on delete cascade,
 client_id uuid not null references public.clients(id) on delete cascade,
 agenda_id uuid not null references public.agendas(id) on delete cascade,
 delivery_key text not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '7 days',
 opened_at timestamptz,
 claimed_batch_id uuid
);
create index if not exists iva_checkout_links_created_idx on public.iva_checkout_links(created_at);
create table if not exists public.iva_reservation_attributions (
 reservation_id uuid primary key references public.reservas(id) on delete cascade,
 link_id uuid not null references public.iva_checkout_links(id) on delete cascade,
 linked_at timestamptz not null default now()
);
create index if not exists iva_reservation_attributions_link_idx on public.iva_reservation_attributions(link_id);
create index if not exists iva_reservation_attributions_date_idx on public.iva_reservation_attributions(linked_at);
alter table public.iva_checkout_links enable row level security;
alter table public.iva_reservation_attributions enable row level security;
revoke all on public.iva_checkout_links,public.iva_reservation_attributions from anon,authenticated;

create or replace function public.iva_issue_checkout_link(p_hash text,p_conversation uuid,p_jid text,p_client uuid,p_agenda uuid,p_delivery text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_lead uuid;
begin
 if p_hash !~ '^[0-9a-f]{64}$' or length(p_delivery) not between 3 and 512 then return false; end if;
 if not exists(select 1 from public.whatsapp_client_identities i where i.client_id=p_client and i.whatsapp_jid=p_jid and i.verified_at is not null) then return false; end if;
 if not exists(select 1 from public.whatsapp_conversations c where c.id=p_conversation and c.participant_jid=p_jid and c.group_jid is null) then return false; end if;
 select l.id into v_lead from public.iva_commercial_leads l where l.client_id=p_client and l.agenda_id=p_agenda and l.source='whatsapp_inbound' and l.last_inbound_at>=now()-interval '1 day';
 if v_lead is null then return false; end if;
 insert into public.iva_checkout_links(token_hash,conversation_id,lead_id,client_id,agenda_id,delivery_key) values(p_hash,p_conversation,v_lead,p_client,p_agenda,p_delivery);
 return true;
end $$;

create or replace function public.iva_open_checkout_link(p_hash text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_agenda uuid; v_lead uuid;
begin
 update public.iva_checkout_links set opened_at=coalesce(opened_at,now()) where token_hash=p_hash and expires_at>now() returning agenda_id,lead_id into v_agenda,v_lead;
 if v_agenda is null then return null; end if;
 update public.iva_commercial_leads set stage='checkout_opened',updated_at=now() where id=v_lead and stage in ('interested','qualified');
 return v_agenda;
end $$;

create or replace function public.iva_link_reservation_batch(p_hash text,p_client uuid,p_batch uuid,p_reservations uuid[])
returns integer language plpgsql security definer set search_path=public as $$
declare v_link public.iva_checkout_links%rowtype; v_count integer;
begin
 if p_batch is null or coalesce(cardinality(p_reservations),0) not between 1 and 200 then return 0; end if;
 select * into v_link from public.iva_checkout_links where token_hash=p_hash and client_id=p_client and opened_at is not null and expires_at>now() for update;
 if v_link.id is null or (v_link.claimed_batch_id is not null and v_link.claimed_batch_id<>p_batch) then return 0; end if;
 if not exists(select 1 from public.reservas r where r.id=any(p_reservations) and r.checkout_batch_id=p_batch and r.checkout_owner_id=p_client and r.client_id=p_client and r.agenda_id=v_link.agenda_id and r.status_pagamento='pendente' and r.created_at>=v_link.opened_at) then return 0; end if;
 insert into public.iva_reservation_attributions(reservation_id,link_id)
 select r.id,v_link.id from public.reservas r where r.id=any(p_reservations) and r.checkout_batch_id=p_batch and r.checkout_owner_id=p_client and r.agenda_id=v_link.agenda_id and r.status_pagamento='pendente' and r.created_at>=v_link.opened_at
 on conflict(reservation_id) do nothing;
 get diagnostics v_count=row_count;
 if v_count>0 then
  update public.iva_checkout_links set claimed_batch_id=p_batch where id=v_link.id;
 end if;
 return v_count;
end $$;

-- Reporting uses explicit attribution + recorded provider purchase evidence and current paid status.
-- The cohort is the reservation links created in the selected period, not all site payments.
create or replace function public.iva_report_sale_attribution(p_since timestamptz)
returns jsonb language sql stable security definer set search_path=public as $$
 with cohort as (
  select r.id,r.checkout_batch_id,r.nsu_transacao,r.status_pagamento,r.valor_pago,l.client_id,l.agenda_id,a.linked_at
  from public.iva_reservation_attributions a join public.iva_checkout_links l on l.id=a.link_id join public.reservas r on r.id=a.reservation_id
  where a.linked_at>=p_since and r.agenda_id=l.agenda_id and r.checkout_owner_id=l.client_id and r.checkout_batch_id=l.claimed_batch_id
 ), paid as (
  select c.* from cohort c
  where c.status_pagamento='pago' and c.nsu_transacao is not null and c.valor_pago is not null
  and exists(select 1 from public.ai_operational_events e where e.source='checkout' and e.event_type='purchase.completed' and e.external_id=c.nsu_transacao and e.occurred_at>=c.linked_at and e.metadata->'reservationIds' ? c.id::text)
 ), per_agenda as (
  select p.agenda_id,ag.title,count(distinct p.id)::integer reservations,coalesce(sum(p.valor_pago),0) revenue
  from paid p join public.agendas ag on ag.id=p.agenda_id group by p.agenda_id,ag.title
 )
 select jsonb_build_object(
  'issuedLinks',(select count(*) from public.iva_checkout_links where created_at>=p_since),
  'openedLinks',(select count(*) from public.iva_checkout_links where opened_at>=p_since),
  'startedCheckouts',(select count(distinct checkout_batch_id) from cohort),
  'confirmedConversions',(select count(distinct checkout_batch_id) from paid),
  'confirmedReservations',(select count(*) from paid),
  'confirmedClients',(select count(distinct client_id) from paid),
  'revenue',(select coalesce(sum(valor_pago),0) from paid),
  'byAgenda',coalesce((select jsonb_agg(jsonb_build_object('label',title,'count',reservations,'revenue',revenue) order by reservations desc,title) from per_agenda),'[]'::jsonb)
 )
$$;
revoke all on function public.iva_issue_checkout_link(text,uuid,text,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.iva_open_checkout_link(text) from public,anon,authenticated;
revoke all on function public.iva_link_reservation_batch(text,uuid,uuid,uuid[]) from public,anon,authenticated;
revoke all on function public.iva_report_sale_attribution(timestamptz) from public,anon,authenticated;
grant execute on function public.iva_issue_checkout_link(text,uuid,text,uuid,uuid,text) to service_role;
grant execute on function public.iva_open_checkout_link(text) to service_role;
grant execute on function public.iva_link_reservation_batch(text,uuid,uuid,uuid[]) to service_role;
grant execute on function public.iva_report_sale_attribution(timestamptz) to service_role;