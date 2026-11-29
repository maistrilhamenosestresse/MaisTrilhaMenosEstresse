begin;
alter table public.nivi_recurring_plans_test add column if not exists responsible_guide text check(responsible_guide in ('wellington','nivea'));
create table if not exists public.nivi_trail_guides_test(
 agenda_id uuid primary key references public.agendas(id) on delete cascade,
 responsible_guide text not null check(responsible_guide in ('wellington','nivea')),
 updated_at timestamptz not null default now()
);
create table if not exists public.nivi_trail_payment_guides_test(
 reservation_id uuid primary key references public.reservas(id) on delete cascade,
 responsible_guide text not null check(responsible_guide in ('wellington','nivea')),
 created_at timestamptz not null default now()
);
alter table public.nivi_trail_guides_test enable row level security;
alter table public.nivi_trail_payment_guides_test enable row level security;
revoke all on public.nivi_trail_guides_test,public.nivi_trail_payment_guides_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_trail_guides_test,public.nivi_trail_payment_guides_test to service_role;
-- Exclusive locks prevent manual link attachment during the conversion.
lock table public.nivi_recurring_plans_test,public.nivi_recurring_installments_test in access exclusive mode;
update public.nivi_recurring_plans_test p set mode='checkout'
where p.mode='pix_manual'
and not exists(select 1 from public.nivi_recurring_installments_test i where i.plan_id=p.id and i.status='open' and (i.manual_link is not null or i.order_id is not null));
create or replace function public.nivi_create_recurring_guided_test(p_client uuid,p_title text,p_total integer,p_count integer,p_due date,p_mode text,p_reminders boolean,p_actor uuid,p_guide text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 if p_guide is null or p_guide not in ('wellington','nivea') then raise exception 'guide required'; end if;
 v_id:=public.nivi_create_recurring_test(p_client,p_title,p_total,p_count,p_due,p_mode,p_reminders,p_actor);
 update public.nivi_recurring_plans_test set responsible_guide=p_guide where id=v_id;
 return v_id;
end $$;
revoke all on function public.nivi_create_recurring_guided_test(uuid,text,integer,integer,date,text,boolean,uuid,text) from public,anon,authenticated;
grant execute on function public.nivi_create_recurring_guided_test(uuid,text,integer,integer,date,text,boolean,uuid,text) to service_role;
create or replace function public.nivi_capture_trail_guides_test(p_reservations uuid[])
returns void language sql security definer set search_path=public as $$
 insert into public.nivi_trail_payment_guides_test(reservation_id,responsible_guide)
 select r.id,g.responsible_guide from public.reservas r join public.nivi_trail_guides_test g on g.agenda_id=r.agenda_id
 where r.id=any(p_reservations) and r.status_pagamento='pendente'
 on conflict(reservation_id) do nothing;
$$;
revoke all on function public.nivi_capture_trail_guides_test(uuid[]) from public,anon,authenticated;
grant execute on function public.nivi_capture_trail_guides_test(uuid[]) to service_role;
notify pgrst,'reload schema';
commit;
