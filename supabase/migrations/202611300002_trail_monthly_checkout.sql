-- Recurring trail purchase: opt-in per adventure; existing manual plans unchanged.
alter table public.agendas add column if not exists monthly_pix_enabled boolean not null default false;
alter table public.nivi_recurring_plans_test
 add column if not exists trail_batch_id uuid,
 add column if not exists trail_deadline date,
 add column if not exists trail_terms_version text,
 add column if not exists trail_accepted_at timestamptz,
 add column if not exists trail_channel text,
 add column if not exists trail_cancel_requested_at timestamptz;
create unique index if not exists nivi_trail_plan_batch_uidx on public.nivi_recurring_plans_test(trail_batch_id) where trail_batch_id is not null;
create table if not exists public.trail_recurring_reservations(
 reservation_id uuid primary key references public.reservas(id) on delete restrict,
 plan_id uuid not null references public.nivi_recurring_plans_test(id) on delete restrict,
 amount_cents integer not null check(amount_cents>0)
);
create index if not exists trail_recurring_reservations_plan_idx on public.trail_recurring_reservations(plan_id);
alter table public.trail_recurring_reservations enable row level security;
revoke all on public.trail_recurring_reservations from public,anon,authenticated;
grant select,insert on public.trail_recurring_reservations to service_role;

create or replace function public.trail_monthly_due(p_start date,p_offset integer)
returns date language sql immutable strict set search_path=public as $$
 select ((date_trunc('month',p_start::timestamp)+make_interval(months=>p_offset))::date
 + least(extract(day from p_start)::integer-1,extract(day from (date_trunc('month',p_start::timestamp)+make_interval(months=>p_offset+1)-interval '1 day'))::integer-1));
$$;

create or replace function public.trail_create_monthly_plan(p_owner uuid,p_ids uuid[],p_count integer,p_day date,p_total integer,p_deadline date,p_terms text,p_channel text,p_reminders boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.agendas%rowtype; p public.nivi_recurring_plans_test%rowtype; v_batch uuid; v_agenda uuid; v_rows integer; v_total bigint; v_plan uuid; v_first uuid; v_today date:=(now() at time zone 'America/Sao_Paulo')::date; v_deadline date; v_actor uuid; v_unit integer; v_schedule jsonb;
begin
 if p_owner is null or p_ids is null or cardinality(p_ids) not between 1 and 20 or p_count is null or p_count not between 2 and 60 or p_terms is distinct from 'monthly-trail-v1' or p_channel is null or p_channel not in ('site','whatsapp') then raise exception 'invalid monthly selection'; end if;
 select min(agenda_id::text)::uuid,min(checkout_batch_id::text)::uuid into v_agenda,v_batch from public.reservas where id=any(p_ids);
 if v_batch is null or v_agenda is null then raise exception 'invalid batch'; end if;
 select * into a from public.agendas where id=v_agenda for update;
 if not found then raise exception 'invalid adventure'; end if;
 perform 1 from public.reservas where id=any(p_ids) order by id for update;
 select count(*) into v_rows from public.reservas where id=any(p_ids) and agenda_id=v_agenda and checkout_batch_id=v_batch and checkout_owner_id=p_owner and purchase_channel='site';
 if v_rows<>cardinality(p_ids) or (select count(*) from public.reservas where checkout_batch_id=v_batch)<>v_rows then raise exception 'invalid batch'; end if;
 select * into p from public.nivi_recurring_plans_test where trail_batch_id=v_batch for update;
 if found then
  if p.client_id<>p_owner or p.installment_count<>p_count or p.total_cents<>p_total or p.trail_deadline<>p_deadline or p.trail_terms_version<>p_terms or p.trail_cancel_requested_at is not null or p.archived_at is not null or (select count(*) from public.trail_recurring_reservations where plan_id=p.id and reservation_id=any(p_ids))<>v_rows then raise exception 'existing monthly plan'; end if;
  v_plan:=p.id;
 else
  if p_day is distinct from v_today or not a.monthly_pix_enabled or a.date is null or a.price is null or a.price<=0 then raise exception 'monthly option unavailable'; end if;
  if exists(select 1 from public.reservas where id=any(p_ids) and (status_pagamento<>'pendente' or nsu_transacao is not null)) then raise exception 'existing payment'; end if;
  v_deadline:=public.trail_monthly_due(a.date,-1);
  v_unit:=round(a.price*100)::integer;
  v_total:=v_unit::bigint*v_rows;
  if v_deadline is distinct from p_deadline or v_total is distinct from p_total::bigint or v_total>100000000 or v_total<p_count*100 or public.trail_monthly_due(v_today,p_count-1)>v_deadline then raise exception 'monthly quote changed'; end if;
  select auth_user_id into v_actor from public.clients where id=p_owner;
  if v_actor is null then raise exception 'account not verified'; end if;
  insert into public.nivi_recurring_plans_test(client_id,title,total_cents,installment_count,first_due,mode,reminders,created_by,trail_batch_id,trail_deadline,trail_terms_version,trail_accepted_at,trail_channel)
  values(p_owner,left('Trilha: '||a.title,120),v_total::integer,p_count,v_today,'checkout',coalesce(p_reminders,false),v_actor,v_batch,v_deadline,p_terms,now(),p_channel) returning id into v_plan;
  insert into public.nivi_recurring_installments_test(plan_id,number,due_date,amount_cents)
  select v_plan,i+1,public.trail_monthly_due(v_today,i),(v_total/p_count+case when i<v_total%p_count then 1 else 0 end)::integer from generate_series(0,p_count-1) i;
  -- Claim all seats before linking the protected financial records.
  update public.reservas set nsu_transacao='REC:'||v_plan::text,metodo_pagamento='PIX_PARCELADO',valor_original=v_unit::numeric/100,valor_pago=0,checkout_claimed_at=null where id=any(p_ids);
  insert into public.trail_recurring_reservations(reservation_id,plan_id,amount_cents) select id,v_plan,v_unit from public.reservas where id=any(p_ids);
  insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(v_actor,'reservation.monthly_accepted','recurring_plan',v_plan,jsonb_build_object('batch_id',v_batch,'reservation_ids',p_ids,'total_cents',v_total,'deadline',v_deadline,'terms_version',p_terms,'channel',p_channel,'reminders',coalesce(p_reminders,false)));
 end if;
 select id into v_first from public.nivi_recurring_installments_test where plan_id=v_plan and number=1 and status='open';
 select jsonb_agg(jsonb_build_object('id',id,'number',number,'due',due_date,'amount',amount_cents,'status',status) order by number) into v_schedule from public.nivi_recurring_installments_test where plan_id=v_plan;
 return jsonb_build_object('planId',v_plan,'firstId',v_first,'schedule',v_schedule);
end $$;

-- Payment reconciliation remains in the same existing recurring payment engine.
create or replace function public.trail_sync_monthly_payment()
returns trigger language plpgsql security definer set search_path=public as $$
declare p public.nivi_recurring_plans_test%rowtype; v_paid bigint; v_count integer; v_complete boolean; v_was_complete boolean; v_ids uuid[]; v_key text;
begin
 if new.status<>'paid' or old.status='paid' then return new; end if;
 select * into p from public.nivi_recurring_plans_test where id=new.plan_id and trail_batch_id is not null for update;
 if not found then return new; end if;
 select coalesce(sum(amount_cents),0) into v_paid from public.nivi_recurring_installments_test where plan_id=p.id and status='paid';
 select count(*),array_agg(reservation_id order by reservation_id) into v_count,v_ids from public.trail_recurring_reservations where plan_id=p.id;
 if v_count=0 or v_paid>p.total_cents then raise exception 'monthly reservation invariant'; end if;
 select bool_and(status_pagamento='pago') into v_was_complete from public.reservas where id=any(v_ids);
 v_complete:=v_paid=p.total_cents; v_key:='REC:'||p.id::text;
 update public.reservas r set valor_pago=(v_paid/v_count+case when x.n<=v_paid%v_count then 1 else 0 end)::numeric/100,
 status_pagamento=case when v_complete then 'pago' else 'pendente' end,
 metodo_pagamento='PIX_PARCELADO',nsu_transacao=v_key
 from (select reservation_id,row_number() over(order by reservation_id) n from public.trail_recurring_reservations where plan_id=p.id) x
 where r.id=x.reservation_id;
 if v_complete and not coalesce(v_was_complete,false) then
  insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p.created_by,'reservation.monthly_fully_paid','recurring_plan',p.id,jsonb_build_object('reservation_ids',v_ids,'total_cents',v_paid));
  -- The Corrida consumes verified complete purchases, not individual installments.
  begin
   insert into public.ai_operational_events(source,event_type,external_id,actor_id,metadata,occurred_at)
   values('checkout','purchase.completed',v_key,p.client_id::text,jsonb_build_object('reservationIds',v_ids,'paidValue',v_paid::numeric/100,'provider','INFINITEPAY','channel','monthly'),now()) on conflict do nothing;
  exception when others then raise warning 'monthly completion analytics unavailable'; end;
 end if;
 return new;
end $$;
drop trigger if exists trail_sync_monthly_payment on public.nivi_recurring_installments_test;
create trigger trail_sync_monthly_payment after update of status on public.nivi_recurring_installments_test for each row execute function public.trail_sync_monthly_payment();

-- Do not silently change accepted amounts/dates, remove installments or transfer seats.
create or replace function public.trail_guard_monthly_installment()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from public.nivi_recurring_plans_test where id=old.plan_id and trail_batch_id is not null) then
  if tg_op='DELETE' then raise exception 'monthly contract must be reconciled'; end if;
  if new.amount_cents is distinct from old.amount_cents or new.due_date is distinct from old.due_date or new.number is distinct from old.number or new.plan_id is distinct from old.plan_id or new.status='cancelled' or (old.status='paid' and new.status<>'paid') then raise exception 'monthly contract must be reconciled'; end if;
 end if;
 if tg_op='DELETE' then return old; end if; return new;
end $$;
drop trigger if exists trail_guard_monthly_installment on public.nivi_recurring_installments_test;
create trigger trail_guard_monthly_installment before update or delete on public.nivi_recurring_installments_test for each row execute function public.trail_guard_monthly_installment();
create or replace function public.trail_guard_monthly_reservation()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from public.trail_recurring_reservations where reservation_id=old.id) and (
 new.client_id is distinct from old.client_id or new.agenda_id is distinct from old.agenda_id or new.checkout_owner_id is distinct from old.checkout_owner_id or new.checkout_batch_id is distinct from old.checkout_batch_id or new.nsu_transacao is distinct from old.nsu_transacao or new.valor_original is distinct from old.valor_original or (pg_trigger_depth()=1 and (new.valor_pago is distinct from old.valor_pago or new.status_pagamento is distinct from old.status_pagamento or new.metodo_pagamento is distinct from old.metodo_pagamento))) then raise exception 'monthly contract must be reconciled'; end if;
 return new;
end $$;
drop trigger if exists trail_guard_monthly_reservation on public.reservas;
create trigger trail_guard_monthly_reservation before update on public.reservas for each row execute function public.trail_guard_monthly_reservation();
create or replace function public.trail_guard_monthly_agenda_date()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.date is distinct from old.date and exists(select 1 from public.trail_recurring_reservations l join public.reservas r on r.id=l.reservation_id join public.nivi_recurring_plans_test p on p.id=l.plan_id where r.agenda_id=old.id and p.trail_deadline>public.trail_monthly_due(new.date,-1) and r.status_pagamento='pendente') then raise exception 'monthly due dates must be reconciled'; end if;
 return new;
end $$;
drop trigger if exists trail_guard_monthly_agenda_date on public.agendas;
create trigger trail_guard_monthly_agenda_date before update of date on public.agendas for each row execute function public.trail_guard_monthly_agenda_date();

-- Cancellation is a request, not an automatic forfeiture or refund.
create or replace function public.trail_request_monthly_cancel(p_owner uuid,p_plan uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare p public.nivi_recurring_plans_test%rowtype;
begin
 select * into p from public.nivi_recurring_plans_test where id=p_plan and client_id=p_owner and trail_batch_id is not null for update;
 if not found then raise exception 'plan not found'; end if;
 if p.trail_cancel_requested_at is not null then return false; end if;
 update public.nivi_recurring_plans_test set trail_cancel_requested_at=now() where id=p_plan;
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p.created_by,'reservation.monthly_cancellation_requested','recurring_plan',p_plan,jsonb_build_object('batch_id',p.trail_batch_id));
 return true;
end $$;
revoke all on function public.trail_monthly_due(date,integer),public.trail_create_monthly_plan(uuid,uuid[],integer,date,integer,date,text,text,boolean),public.trail_sync_monthly_payment(),public.trail_guard_monthly_installment(),public.trail_guard_monthly_reservation(),public.trail_guard_monthly_agenda_date(),public.trail_request_monthly_cancel(uuid,uuid) from public,anon,authenticated;
grant execute on function public.trail_monthly_due(date,integer),public.trail_create_monthly_plan(uuid,uuid[],integer,date,integer,date,text,text,boolean),public.trail_request_monthly_cancel(uuid,uuid) to service_role;

create or replace function public.trail_guard_monthly_new_order()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from public.nivi_recurring_plans_test where id=new.plan_id and trail_batch_id is not null and (trail_cancel_requested_at is not null or archived_at is not null)) then raise exception 'monthly cancellation pending'; end if;
 return new;
end $$;
drop trigger if exists trail_guard_monthly_new_order on public.nivi_recurring_orders_test;
create trigger trail_guard_monthly_new_order before insert on public.nivi_recurring_orders_test for each row execute function public.trail_guard_monthly_new_order();
revoke all on function public.trail_guard_monthly_new_order() from public,anon,authenticated;

notify pgrst,'reload schema';
