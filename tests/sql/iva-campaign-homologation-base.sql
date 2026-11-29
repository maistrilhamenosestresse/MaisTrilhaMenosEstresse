create extension if not exists pgcrypto;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
create table if not exists public.clients(id uuid primary key default gen_random_uuid(),full_name text,email text,phone text);
create table if not exists public.agendas(id uuid primary key default gen_random_uuid(),title text not null,date date not null,price numeric(12,2),accepted_payment_methods text[] default array['PIX']::text[]);
