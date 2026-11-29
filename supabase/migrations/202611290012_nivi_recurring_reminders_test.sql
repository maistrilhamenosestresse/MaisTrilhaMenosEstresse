begin;
create table if not exists public.nivi_recurring_reminders_test(
 id uuid primary key default gen_random_uuid(),
 installment_id uuid not null references public.nivi_recurring_installments_test(id),
 notice_day date not null, due_date date not null,
 kind text not null check(kind in ('upcoming','overdue')),
 source text not null check(source in ('auto','manual')),
 actor_id uuid, state text not null default 'processing' check(state in ('processing','accepted','rejected','uncertain','skipped')),
 provider_id text, error_code text, created_at timestamptz not null default now(), finished_at timestamptz,
 unique(installment_id,notice_day)
);
alter table public.nivi_recurring_reminders_test enable row level security;
revoke all on public.nivi_recurring_reminders_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_recurring_reminders_test to service_role;
create index if not exists nivi_recurring_reminders_day_idx on public.nivi_recurring_reminders_test(notice_day,installment_id);
create or replace function public.nivi_recurring_reminder_candidates_test(p_limit integer)
returns table(installment_id uuid) language sql security definer set search_path=public as $$
 select i.id from public.nivi_recurring_installments_test i
 join public.nivi_recurring_plans_test p on p.id=i.plan_id
 where i.status='open' and p.reminders and p.archived_at is null
 and i.due_date in ((now() at time zone 'America/Sao_Paulo')::date+1,(now() at time zone 'America/Sao_Paulo')::date-3)
 and not exists(select 1 from public.nivi_recurring_reminders_test n where n.installment_id=i.id and n.notice_day=(now() at time zone 'America/Sao_Paulo')::date)
 order by i.due_date,i.id limit least(greatest(p_limit,1),500);
$$;
create or replace function public.nivi_claim_recurring_reminder_test(p_id uuid,p_actor uuid,p_due date)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid; v_due date; v_now date:=(now() at time zone 'America/Sao_Paulo')::date;
begin
 select i.due_date into v_due from public.nivi_recurring_installments_test i join public.nivi_recurring_plans_test p on p.id=i.plan_id
 where i.id=p_id and i.status='open' and p.reminders and p.archived_at is null for update of i,p;
 if not found or v_due<>p_due or (p_actor is null and v_due not in (v_now+1,v_now-3)) then return null; end if;
 insert into public.nivi_recurring_reminders_test(installment_id,notice_day,due_date,kind,source,actor_id)
 values(p_id,v_now,v_due,case when v_due<v_now then 'overdue' else 'upcoming' end,case when p_actor is null then 'auto' else 'manual' end,p_actor)
 on conflict(installment_id,notice_day) do nothing returning id into v_id;
 return v_id;
end $$;
revoke all on function public.nivi_recurring_reminder_candidates_test(integer),public.nivi_claim_recurring_reminder_test(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.nivi_recurring_reminder_candidates_test(integer),public.nivi_claim_recurring_reminder_test(uuid,uuid,date) to service_role;
notify pgrst,'reload schema';
commit;
