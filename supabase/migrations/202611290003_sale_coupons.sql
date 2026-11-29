create table if not exists public.sale_coupons (
 id uuid primary key default gen_random_uuid(), code text unique not null check(code ~ '^[A-Z0-9][A-Z0-9_-]{2,39}$'), agenda_id uuid not null references public.agendas(id) on delete cascade, discount_percent numeric(5,2) not null check(discount_percent>0 and discount_percent<=99), expires_at timestamptz, stackable boolean not null default false, active boolean not null default true, created_at timestamptz not null default now()
);
alter table public.sale_coupons enable row level security;
revoke all on public.sale_coupons from anon,authenticated;
grant select,insert,update,delete on public.sale_coupons to service_role;
