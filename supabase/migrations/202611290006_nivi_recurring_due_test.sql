begin;
create or replace function public.nivi_recurring_due_test(p_id uuid,p_due date,p_actor uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare v public.nivi_recurring_installments_test%rowtype;
begin
 select * into v from public.nivi_recurring_installments_test where id=p_id for update;
 if not found or v.status<>'open' or v.order_id is not null or v.manual_link is not null or p_due is null or p_due>current_date+interval '5 years' then raise exception 'invalid date change'; end if;
 update public.nivi_recurring_installments_test set due_date=p_due where id=p_id;
 delete from public.nivi_recurring_notices_test where installment_id=p_id and state='skipped';
 insert into public.audit_logs(actor_id,action,resource_type,resource_id,metadata) values(p_actor,'admin.recurring_due_changed','recurring_installment_test',p_id,jsonb_build_object('previous_due',v.due_date,'new_due',p_due));
 return true;
end $$;
revoke all on function public.nivi_recurring_due_test(uuid,date,uuid) from public,anon,authenticated;
grant execute on function public.nivi_recurring_due_test(uuid,date,uuid) to service_role;
notify pgrst,'reload schema';
commit;