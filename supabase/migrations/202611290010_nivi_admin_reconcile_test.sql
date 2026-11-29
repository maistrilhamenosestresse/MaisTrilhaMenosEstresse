begin;
alter table public.nivi_recurring_installments_test drop constraint if exists nivi_recurring_installments_test_status_check;
alter table public.nivi_recurring_installments_test add constraint nivi_recurring_installments_test_status_check check(status in ('open','paid','cancelled'));
alter table public.nivi_recurring_installments_test add column if not exists manual_method text check(manual_method in ('pix','credit_card','other'));
alter table public.nivi_recurring_plans_test add column if not exists archived_at timestamptz;
create or replace function public.nivi_admin_recurring_edit_test(p_id uuid,p_due date,p_amount integer,p_actor uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v public.nivi_recurring_installments_test%rowtype; v_total bigint;
begin
 perform p.id from public.nivi_recurring_plans_test p join public.nivi_recurring_installments_test i on i.plan_id=p.id where i.id=p_id for update of p;
 select * into v from public.nivi_recurring_installments_test where id=p_id for update;
 if not found or v.status<>'open' or v.order_id is not null or v.manual_link is not null or p_due is null or p_due>current_date+interval '5 years' or p_amount not between 100 and 100000000 then raise exception 'invalid edit'; end if;
 select sum(amount_cents) into v_total from public.nivi_recurring_installments_test where plan_id=v.plan_id and status<>'cancelled' and id<>p_id;
 if coalesce(v_total,0)+p_amount>100000000 then raise exception 'total too large'; end if;
 update public.nivi_recurring_installments_test set due_date=p_due,amount_cents=p_amount where id=p_id;
 update public.nivi_recurring_plans_test set total_cents=coalesce(v_total,0)+p_amount,first_due=(select min(due_date) from public.nivi_recurring_installments_test where plan_id=v.plan_id and status<>'cancelled') where id=v.plan_id;
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,'admin.recurring_edited','recurring_installment_test',p_id,jsonb_build_object('old_amount',v.amount_cents,'new_amount',p_amount,'old_due',v.due_date,'new_due',p_due));
 return true;
end $$;
create or replace function public.nivi_admin_recurring_delete_test(p_id uuid,p_plan boolean,p_actor uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_plan uuid; v_total bigint; v_count integer;
begin
 if p_plan then v_plan:=p_id; else select plan_id into v_plan from public.nivi_recurring_installments_test where id=p_id; end if;
 perform 1 from public.nivi_recurring_plans_test where id=v_plan and archived_at is null for update;
 if not found then raise exception 'not found'; end if;
 perform 1 from public.nivi_recurring_installments_test where plan_id=v_plan and (p_plan or id=p_id) for update;
 if not found or exists(select 1 from public.nivi_recurring_installments_test where plan_id=v_plan and (p_plan or id=p_id) and (status='paid' or order_id is not null or manual_link is not null)) or not exists(select 1 from public.nivi_recurring_installments_test where plan_id=v_plan and (p_plan or id=p_id) and status='open') then raise exception 'linked or paid'; end if;
 update public.nivi_recurring_installments_test set status='cancelled' where plan_id=v_plan and (p_plan or id=p_id) and status='open';
 select count(*),coalesce(sum(amount_cents),0) into v_count,v_total from public.nivi_recurring_installments_test where plan_id=v_plan and status<>'cancelled';
 if v_count=0 then update public.nivi_recurring_plans_test set archived_at=now() where id=v_plan;
 else update public.nivi_recurring_plans_test set total_cents=v_total,first_due=(select min(due_date) from public.nivi_recurring_installments_test where plan_id=v_plan and status<>'cancelled') where id=v_plan; end if;
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,case when p_plan then 'admin.recurring_plan_deleted' else 'admin.recurring_installment_deleted' end,case when p_plan then 'recurring_plan_test' else 'recurring_installment_test' end,p_id,jsonb_build_object('plan_id',v_plan,'remaining_cents',v_total));
 return true;
end $$;
create or replace function public.nivi_admin_recurring_paid_test(p_id uuid,p_ref text,p_method text,p_amount integer,p_charged integer,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare v public.nivi_recurring_installments_test%rowtype; o public.nivi_recurring_orders_test%rowtype; v_plan uuid; v_ref text:=trim(p_ref); v_sum bigint;
begin
 if v_ref is null or length(v_ref) not between 8 and 150 or p_method not in ('pix','credit_card','other') or p_amount is null or p_charged is null or p_charged<p_amount or p_charged>200000000 then raise exception 'invalid receipt'; end if;
 perform pg_advisory_xact_lock(hashtextextended(v_ref,0));
 select plan_id into v_plan from public.nivi_recurring_installments_test where id=p_id;
 perform 1 from public.nivi_recurring_plans_test where id=v_plan and archived_at is null for update;
 if not found then raise exception 'plan not found'; end if;
 select * into v from public.nivi_recurring_installments_test where id=p_id;
 if not found or v.status<>'open' then raise exception 'not open'; end if;
 if v.order_id is not null then
  select * into o from public.nivi_recurring_orders_test where id=v.order_id for update;
  if not found or o.state not in ('pending','uncertain') or p_method='other' or o.amount_cents<>p_amount then raise exception 'invalid linked payment'; end if;
  perform 1 from public.nivi_recurring_installments_test where order_id=o.id for update;
  select coalesce(sum(amount_cents),0) into v_sum from public.nivi_recurring_installments_test where order_id=o.id and status='open';
  if v_sum<>o.amount_cents then raise exception 'amount mismatch'; end if;
 else
  perform 1 from public.nivi_recurring_installments_test where id=p_id and status='open' and order_id is null for update;
  if not found or v.amount_cents<>p_amount then raise exception 'amount mismatch'; end if;
 end if;
 if exists(select 1 from public.nivi_recurring_orders_test where transaction_nsu=v_ref) or exists(select 1 from public.nivi_recurring_installments_test where manual_receipt=v_ref) or exists(select 1 from public.infinitepay_checkouts where transaction_nsu=v_ref) then raise exception 'duplicate receipt'; end if;
 if v.order_id is not null then
  update public.nivi_recurring_orders_test set state='paid',transaction_nsu=v_ref,capture_method=p_method,paid_amount_cents=p_charged,paid_at=now() where id=o.id;
  update public.nivi_recurring_installments_test set status='paid',paid_at=now(),manual_receipt=v_ref,manual_method=p_method where order_id=o.id and status='open';
 else
  update public.nivi_recurring_installments_test set status='paid',paid_at=now(),manual_receipt=v_ref,manual_method=p_method where id=p_id;
 end if;
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,'admin.recurring_manual_reconciled',case when v.order_id is null then 'recurring_installment_test' else 'recurring_order_test' end,coalesce(v.order_id,p_id),jsonb_build_object('reference',v_ref,'method',p_method,'amount_cents',p_amount,'charged_cents',p_charged));
 return jsonb_build_object('id',coalesce(v.order_id,p_id),'manual',v.order_id is null);
end $$;
revoke all on function public.nivi_admin_recurring_edit_test(uuid,date,integer,uuid),public.nivi_admin_recurring_delete_test(uuid,boolean,uuid),public.nivi_admin_recurring_paid_test(uuid,text,text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.nivi_admin_recurring_edit_test(uuid,date,integer,uuid),public.nivi_admin_recurring_delete_test(uuid,boolean,uuid),public.nivi_admin_recurring_paid_test(uuid,text,text,integer,integer,uuid) to service_role;
notify pgrst,'reload schema';
commit;
