-- Enforce the extra monthly safety slot for new plans of three or more installments.
-- Existing agreements retain their original schedule and terms version.
create or replace function public.trail_create_monthly_plan(p_owner uuid,p_ids uuid[],p_count integer,p_day date,p_total integer,p_deadline date,p_terms text,p_channel text,p_reminders boolean)
returns jsonb language plpgsql security definer set search_path=public as $$
declare a public.agendas%rowtype; p public.nivi_recurring_plans_test%rowtype; v_batch uuid; v_agenda uuid; v_rows integer; v_total bigint; v_plan uuid; v_first uuid; v_today date:=(now() at time zone 'America/Sao_Paulo')::date; v_deadline date; v_actor uuid; v_unit integer; v_schedule jsonb;
begin
 if p_owner is null or p_ids is null or cardinality(p_ids) not between 1 and 20 or p_count is null or p_count not between 2 and 60 or (p_terms is null or p_terms not in ('monthly-trail-v1','monthly-trail-v2')) or p_channel is null or p_channel not in ('site','whatsapp') then raise exception 'invalid monthly selection'; end if;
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
  if v_deadline is distinct from p_deadline or v_total is distinct from p_total::bigint or v_total>100000000 or v_total<p_count*100 or (public.trail_monthly_due(v_today,p_count-1)>v_deadline or (p_count>2 and public.trail_monthly_due(v_today,p_count)>v_deadline)) then raise exception 'monthly quote changed'; end if;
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
notify pgrst,'reload schema';
