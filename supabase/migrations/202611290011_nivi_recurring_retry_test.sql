begin;
alter table public.nivi_recurring_orders_test add column if not exists duplicate_payments integer not null default 0;
create table if not exists public.nivi_recurring_attempts_test(
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.nivi_recurring_orders_test(id),
 state text not null check(state in ('creating','pending','uncertain')), checkout_url text, created_at timestamptz not null default now()
);
create index if not exists nivi_recurring_attempts_order_idx on public.nivi_recurring_attempts_test(order_id,created_at);
create table if not exists public.nivi_recurring_extra_payments_test(
 transaction_nsu text primary key, order_id uuid not null references public.nivi_recurring_orders_test(id), attempt_id uuid not null,
 invoice_slug text not null, capture_method text not null, paid_amount_cents integer not null, created_at timestamptz not null default now()
);
alter table public.nivi_recurring_attempts_test enable row level security;
alter table public.nivi_recurring_extra_payments_test enable row level security;
revoke all on public.nivi_recurring_attempts_test,public.nivi_recurring_extra_payments_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_recurring_attempts_test,public.nivi_recurring_extra_payments_test to service_role;
create or replace function public.nivi_retry_recurring_test(p_order uuid,p_client uuid,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare o public.nivi_recurring_orders_test%rowtype; v_id uuid; v_title text; v_count integer;
begin
 select * into o from public.nivi_recurring_orders_test where id=p_order for update;
 if not found or o.state not in ('pending','uncertain') or (p_client is not null and o.client_id<>p_client) or (p_client is null and p_actor is null) then raise exception 'invalid order'; end if;
 if exists(select 1 from public.nivi_recurring_attempts_test where order_id=o.id and state='creating' and created_at>now()-interval '2 minutes') or (select count(*) from public.nivi_recurring_attempts_test where order_id=o.id and id<>o.id and created_at>now()-interval '1 hour')>=3 then raise exception 'retry limit'; end if;
 select count(*) into v_count from public.nivi_recurring_installments_test where order_id=o.id and status='open';
 if v_count=0 then raise exception 'no open installments'; end if;
 select title into v_title from public.nivi_recurring_plans_test where id=o.plan_id and archived_at is null;
 if not found then raise exception 'plan not found'; end if;
 insert into public.nivi_recurring_attempts_test(id,order_id,state,checkout_url,created_at) values(o.id,o.id,case when o.checkout_url is null then 'uncertain' else 'pending' end,o.checkout_url,o.created_at) on conflict(id) do nothing;
 insert into public.nivi_recurring_attempts_test(order_id,state) values(o.id,'creating') returning id into v_id;
 if p_actor is not null then insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,'admin.recurring_retry','recurring_order_test',o.id,jsonb_build_object('attempt_id',v_id)); end if;
 return jsonb_build_object('id',v_id,'amount',o.amount_cents,'title',v_title,'count',v_count);
end $$;
create or replace function public.nivi_finish_recurring_retry_test(p_attempt uuid,p_url text)
returns boolean language plpgsql security definer set search_path=public as $$
declare v_order uuid; v_state text;
begin
 select order_id into v_order from public.nivi_recurring_attempts_test where id=p_attempt and id<>order_id;
 if not found then raise exception 'invalid attempt'; end if;
 select state into v_state from public.nivi_recurring_orders_test where id=v_order for update;
 update public.nivi_recurring_attempts_test set state=case when p_url is null then 'uncertain' else 'pending' end,checkout_url=p_url where id=p_attempt and state='creating';
 if not found then return false; end if;
 if p_url is null or v_state='paid' then return false; end if;
 if exists(select 1 from public.nivi_recurring_attempts_test a join public.nivi_recurring_attempts_test b on b.id=p_attempt where a.order_id=v_order and a.created_at>b.created_at) then return false; end if;
 update public.nivi_recurring_orders_test set state='pending',checkout_url=p_url,cancel_requested_at=null where id=v_order;
 return true;
end $$;
create or replace function public.nivi_finalize_recurring_attempt_test(p_order uuid,p_attempt uuid,p_tx text,p_slug text,p_method text,p_amount integer,p_paid integer,p_installments integer)
returns text language plpgsql security definer set search_path=public as $$
declare o public.nivi_recurring_orders_test%rowtype; inserted integer;
begin
 select * into o from public.nivi_recurring_orders_test where id=p_order for update;
 if not found or (p_attempt<>p_order and not exists(select 1 from public.nivi_recurring_attempts_test where id=p_attempt and order_id=p_order)) or p_amount<>o.amount_cents or p_paid<p_amount or p_method not in ('pix','credit_card') or p_installments not between 1 and 12 then raise exception 'invalid payment'; end if;
 if o.state='paid' then
  if o.transaction_nsu=p_tx then return 'paid'; end if;
  insert into public.nivi_recurring_extra_payments_test(transaction_nsu,order_id,attempt_id,invoice_slug,capture_method,paid_amount_cents) values(p_tx,p_order,p_attempt,p_slug,p_method,p_paid) on conflict(transaction_nsu) do nothing;
  get diagnostics inserted=row_count;
  if inserted>0 then update public.nivi_recurring_orders_test set duplicate_payments=duplicate_payments+1 where id=p_order; end if;
  return 'duplicate_payment';
 end if;
 perform public.nivi_finalize_recurring_test(p_order,p_tx,p_slug,p_method,p_amount,p_paid,p_installments);
 return 'paid';
end $$;
revoke all on function public.nivi_retry_recurring_test(uuid,uuid,uuid),public.nivi_finish_recurring_retry_test(uuid,text),public.nivi_finalize_recurring_attempt_test(uuid,uuid,text,text,text,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.nivi_retry_recurring_test(uuid,uuid,uuid),public.nivi_finish_recurring_retry_test(uuid,text),public.nivi_finalize_recurring_attempt_test(uuid,uuid,text,text,text,integer,integer,integer) to service_role;
notify pgrst,'reload schema';
commit;
