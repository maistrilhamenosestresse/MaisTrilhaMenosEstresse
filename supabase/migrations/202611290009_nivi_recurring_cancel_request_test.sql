begin;
alter table public.nivi_recurring_orders_test add column if not exists cancel_requested_at timestamptz;
create or replace function public.nivi_recurring_cancel_request_test(p_order uuid,p_client uuid,p_actor uuid,p_cancel boolean)
returns boolean language plpgsql security definer set search_path=public as $$
declare v public.nivi_recurring_orders_test%rowtype;
begin
 select * into v from public.nivi_recurring_orders_test where id=p_order for update;
 if not found or v.state<>'pending' or v.checkout_url is null or (p_client is not null and v.client_id<>p_client) or (p_client is null and p_actor is null) then raise exception 'invalid charge'; end if;
 update public.nivi_recurring_orders_test set cancel_requested_at=case when p_cancel then coalesce(cancel_requested_at,now()) else null end where id=p_order;
 if p_actor is not null then
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,case when p_cancel then 'admin.recurring_cancel_requested' else 'admin.recurring_resumed' end,'recurring_order_test',p_order,jsonb_build_object('provider_cancelled',false));
 end if;
 return true;
end $$;
revoke all on function public.nivi_recurring_cancel_request_test(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.nivi_recurring_cancel_request_test(uuid,uuid,uuid,boolean) to service_role;
notify pgrst,'reload schema';
commit;
