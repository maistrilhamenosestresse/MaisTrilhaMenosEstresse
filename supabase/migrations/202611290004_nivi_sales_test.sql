begin;
create table if not exists public.nivi_sales_events_test(
 event_key text primary key, sender_key text not null, kind text not null, agenda_id uuid, profile text, order_nsu text, outcome text, created_at timestamptz not null default now()
);
create index if not exists nivi_sales_events_date_test on public.nivi_sales_events_test(created_at);
create table if not exists public.nivi_sales_reports_test(
 report_key text primary key, kind text not null, summary jsonb not null, state text not null, channel text, created_at timestamptz not null default now(), finished_at timestamptz
);
alter table public.nivi_sales_events_test enable row level security;
alter table public.nivi_sales_reports_test enable row level security;
revoke all on public.nivi_sales_events_test,public.nivi_sales_reports_test from public,anon,authenticated;
grant select,insert,update,delete on public.nivi_sales_events_test,public.nivi_sales_reports_test to service_role;
create or replace function public.nivi_sales_weekly_test(p_start timestamptz,p_end timestamptz)
returns jsonb language sql security definer set search_path=public as $$
with events as (select * from public.nivi_sales_events_test where created_at>=p_start and created_at<p_end),
orders as (select distinct order_nsu from events where kind='checkout' and order_nsu is not null),
paid as (select c.paid_amount_cents from public.infinitepay_checkouts c join orders o on c.order_nsu=o.order_nsu where c.status='paid'),
trails as (select a.title,count(*) as interests from events e join public.agendas a on a.id=e.agenda_id where e.kind='interest' group by a.id,a.title order by interests desc limit 10),
profiles as (select profile,count(distinct sender_key) as n from events where profile is not null group by profile),
referrals as (select count(*) as n,coalesce(sum(points),0) as points from public.corrida_score_events where event_kind='referral_join' and occurred_at>=p_start and occurred_at<p_end)
select jsonb_build_object('contacts',(select count(distinct sender_key) from events where kind='inbound'),'messages',(select count(*) from events where kind='inbound'),'responses',(select count(*) from events where kind='response' and outcome='accepted'),'handoffs',(select count(*) from events where kind='handoff'),'unresolved',(select count(*) from events where kind='unresolved'),'booking_starts',(select count(*) from events where kind='booking'),'orders',(select count(*) from orders),'paid_orders',(select count(*) from paid),'paid_cents',(select coalesce(sum(paid_amount_cents),0) from paid),'profiles',(select coalesce(jsonb_object_agg(profile,n),'{}') from profiles),'trails',(select coalesce(jsonb_agg(to_jsonb(trails)),'[]') from trails),'referrals',(select n from referrals),'referral_points',(select points from referrals));
$$;
revoke all on function public.nivi_sales_weekly_test(timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.nivi_sales_weekly_test(timestamptz,timestamptz) to service_role;
notify pgrst,'reload schema';
commit;
