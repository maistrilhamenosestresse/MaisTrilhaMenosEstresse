begin;
create table if not exists public.nivi_recurring_plans_test(
 id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients(id), title text not null check(length(title) between 3 and 120), total_cents integer not null check(total_cents>0), installment_count integer not null check(installment_count between 1 and 60), first_due date not null, mode text not null check(mode in ('pix_manual','checkout')), reminders boolean not null default false, created_by uuid not null, created_at timestamptz not null default now()
);
create table if not exists public.nivi_recurring_orders_test(
 id uuid primary key default gen_random_uuid(), plan_id uuid not null references public.nivi_recurring_plans_test(id), client_id uuid not null references public.clients(id), amount_cents integer not null check(amount_cents>0), state text not null default 'creating' check(state in ('creating','pending','paid','uncertain')), checkout_url text, transaction_nsu text unique, invoice_slug text, capture_method text, paid_amount_cents integer, installments integer, paid_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.nivi_recurring_installments_test(
 id uuid primary key default gen_random_uuid(), plan_id uuid not null references public.nivi_recurring_plans_test(id), number integer not null, due_date date not null, amount_cents integer not null check(amount_cents>0), status text not null default 'open' check(status in ('open','paid')), order_id uuid references public.nivi_recurring_orders_test(id), manual_link text, manual_receipt text, paid_at timestamptz, unique(plan_id,number)
);
create table if not exists public.nivi_recurring_auth_test(sender_key text primary key,ciphertext text not null,expires_at timestamptz not null);
create table if not exists public.nivi_recurring_notices_test(installment_id uuid primary key references public.nivi_recurring_installments_test(id),state text not null,created_at timestamptz not null default now(),provider_id text);
alter table public.nivi_recurring_plans_test enable row level security;
alter table public.nivi_recurring_orders_test enable row level security;
alter table public.nivi_recurring_installments_test enable row level security;
alter table public.nivi_recurring_auth_test enable row level security;
alter table public.nivi_recurring_notices_test enable row level security;
revoke all on public.nivi_recurring_plans_test,public.nivi_recurring_orders_test,public.nivi_recurring_installments_test,public.nivi_recurring_auth_test,public.nivi_recurring_notices_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_recurring_plans_test,public.nivi_recurring_orders_test,public.nivi_recurring_installments_test,public.nivi_recurring_auth_test,public.nivi_recurring_notices_test to service_role;
create or replace function public.nivi_create_recurring_test(p_client uuid,p_title text,p_total integer,p_count integer,p_due date,p_mode text,p_reminders boolean,p_actor uuid)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; i integer; v_month date; v_due date; v_amount integer;
begin
 if p_count not between 1 and 60 or p_total<p_count*100 or p_total>100000000 or p_due is null or p_due>current_date+interval '5 years' then raise exception 'invalid plan'; end if;
 insert into public.nivi_recurring_plans_test(client_id,title,total_cents,installment_count,first_due,mode,reminders,created_by) values(p_client,trim(p_title),p_total,p_count,p_due,p_mode,p_reminders,p_actor) returning id into v_id;
 for i in 0..p_count-1 loop
  v_month=(date_trunc('month',p_due)+make_interval(months=>i))::date;
  v_due=v_month+least(extract(day from p_due)::integer-1,extract(day from (v_month+interval '1 month - 1 day'))::integer-1);
  v_amount=p_total/p_count+case when i<p_total%p_count then 1 else 0 end;
  insert into public.nivi_recurring_installments_test(plan_id,number,due_date,amount_cents) values(v_id,i+1,v_due,v_amount);
 end loop;
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,'admin.recurring_created','recurring_plan_test',v_id,jsonb_build_object('total_cents',p_total,'count',p_count,'mode',p_mode));
 return v_id;
end $$;
create or replace function public.nivi_claim_recurring_test(p_client uuid,p_plan uuid,p_ids uuid[])
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_plan public.nivi_recurring_plans_test%rowtype; v_count integer; v_amount integer; v_order uuid; v_existing uuid; v_result public.nivi_recurring_orders_test%rowtype;
begin
 select * into v_plan from public.nivi_recurring_plans_test where id=p_plan and client_id=p_client for update;
 if not found or v_plan.mode<>'checkout' or cardinality(p_ids) not between 1 and 60 then raise exception 'invalid selection'; end if;
 select count(*),coalesce(sum(amount_cents),0)::integer into v_count,v_amount from public.nivi_recurring_installments_test where plan_id=p_plan and id=any(p_ids) and status='open';
 if v_count<>cardinality(p_ids) then raise exception 'invalid selection'; end if;
 select order_id into v_existing from public.nivi_recurring_installments_test where plan_id=p_plan and id=any(p_ids) and order_id is not null limit 1;
 if v_existing is not null then
  if exists(select 1 from public.nivi_recurring_installments_test where plan_id=p_plan and id=any(p_ids) and order_id is distinct from v_existing) or exists(select 1 from public.nivi_recurring_installments_test where order_id=v_existing and not(id=any(p_ids))) then raise exception 'existing charge'; end if;
  select * into v_result from public.nivi_recurring_orders_test where id=v_existing and client_id=p_client;
  return jsonb_build_object('id',v_result.id,'state',v_result.state,'url',v_result.checkout_url,'amount',v_result.amount_cents,'created',false);
 end if;
 insert into public.nivi_recurring_orders_test(plan_id,client_id,amount_cents) values(p_plan,p_client,v_amount) returning id into v_order;
 update public.nivi_recurring_installments_test set order_id=v_order where plan_id=p_plan and id=any(p_ids);
 return jsonb_build_object('id',v_order,'state','creating','amount',v_amount,'created',true);
end $$;
create or replace function public.nivi_finalize_recurring_test(p_order uuid,p_tx text,p_slug text,p_method text,p_amount integer,p_paid integer,p_installments integer)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_order public.nivi_recurring_orders_test%rowtype; v_sum integer;
begin
 select * into v_order from public.nivi_recurring_orders_test where id=p_order for update;
 if not found then raise exception 'not found'; end if;
 if v_order.state='paid' then if v_order.transaction_nsu<>p_tx then raise exception 'transaction conflict'; end if; return false; end if;
 if p_amount<>v_order.amount_cents or p_paid<p_amount or p_method not in ('pix','credit_card') or p_installments not between 1 and 12 then raise exception 'amount mismatch'; end if;
 select coalesce(sum(amount_cents),0)::integer into v_sum from public.nivi_recurring_installments_test where order_id=p_order and status='open';
 if v_sum<>v_order.amount_cents then raise exception 'installment mismatch'; end if;
 update public.nivi_recurring_orders_test set state='paid',transaction_nsu=p_tx,invoice_slug=p_slug,capture_method=p_method,paid_amount_cents=p_paid,installments=p_installments,paid_at=now() where id=p_order;
 update public.nivi_recurring_installments_test set status='paid',paid_at=now() where order_id=p_order and status='open';
 return true;
end $$;
create or replace function public.nivi_manual_recurring_test(p_id uuid,p_link text,p_receipt text,p_actor uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v public.nivi_recurring_installments_test%rowtype; v_mode text;
begin
 select * into v from public.nivi_recurring_installments_test where id=p_id for update;
 if not found or v.status<>'open' or v.order_id is not null then raise exception 'invalid installment'; end if;
 select mode into v_mode from public.nivi_recurring_plans_test where id=v.plan_id;
 if v_mode<>'pix_manual' then raise exception 'manual not allowed'; end if;
 if p_receipt is not null then
  if length(trim(p_receipt)) not between 8 and 200 then raise exception 'invalid receipt'; end if;
  update public.nivi_recurring_installments_test set status='paid',paid_at=now(),manual_receipt=trim(p_receipt) where id=p_id;
 else
  update public.nivi_recurring_installments_test set manual_link=p_link where id=p_id;
 end if;
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,case when p_receipt is not null then 'admin.recurring_manual_paid' else 'admin.recurring_link_attached' end,'recurring_installment_test',p_id,jsonb_build_object('plan_id',v.plan_id));
 return true;
end $$;
revoke all on function public.nivi_create_recurring_test(uuid,text,integer,integer,date,text,boolean,uuid),public.nivi_claim_recurring_test(uuid,uuid,uuid[]),public.nivi_finalize_recurring_test(uuid,text,text,text,integer,integer,integer),public.nivi_manual_recurring_test(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.nivi_create_recurring_test(uuid,text,integer,integer,date,text,boolean,uuid),public.nivi_claim_recurring_test(uuid,uuid,uuid[]),public.nivi_finalize_recurring_test(uuid,text,text,text,integer,integer,integer),public.nivi_manual_recurring_test(uuid,text,text,uuid) to service_role;
notify pgrst,'reload schema';
commit;
