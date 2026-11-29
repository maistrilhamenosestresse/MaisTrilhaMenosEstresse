-- IVa: fila persistente e outbox. Aplicar apenas em ambiente autorizado.
create table if not exists public.iva_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  kind text not null check (kind in ('inbound_message','memory_task','commercial_task')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','processing','completed','dead')),
  attempts integer not null default 0,
  max_attempts integer not null default 5 check (max_attempts between 1 and 20),
  available_at timestamptz not null default now(),
  leased_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists iva_jobs_claim_idx on public.iva_jobs (available_at, created_at)
  where status in ('pending','processing');

create table if not exists public.iva_outbox (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  job_id uuid references public.iva_jobs(id),
  channel text not null check (channel in ('whatsapp','internal')),
  target text not null,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','dead')),
  attempts integer not null default 0,
  max_attempts integer not null default 5 check (max_attempts between 1 and 20),
  available_at timestamptz not null default now(),
  leased_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists iva_outbox_claim_idx on public.iva_outbox (available_at, created_at)
  where status in ('pending','sending');

create or replace function public.iva_claim_job(p_lease_seconds integer default 90)
returns public.iva_jobs language plpgsql security definer set search_path = public as $$
declare result public.iva_jobs;
begin
  update public.iva_jobs set status='dead', leased_until=null, last_error='Tentativas esgotadas após expiração do lease'
  where status='processing' and leased_until<now() and attempts>=max_attempts;
  update public.iva_jobs set status='processing', attempts=attempts+1,
    leased_until=now()+make_interval(secs => greatest(10,least(p_lease_seconds,600)))
  where id = (select id from public.iva_jobs where
    (status='pending' and available_at<=now()) or (status='processing' and leased_until<now())
    order by available_at,created_at for update skip locked limit 1)
  returning * into result;
  return result;
end $$;
create or replace function public.iva_claim_outbox(p_lease_seconds integer default 90)
returns public.iva_outbox language plpgsql security definer set search_path = public as $$
declare result public.iva_outbox;
begin
  update public.iva_outbox set status='dead', leased_until=null, last_error='Tentativas esgotadas após expiração do lease'
  where status='sending' and leased_until<now() and attempts>=max_attempts;
  update public.iva_outbox set status='sending', attempts=attempts+1,
    leased_until=now()+make_interval(secs => greatest(10,least(p_lease_seconds,600)))
  where id = (select id from public.iva_outbox where
    (status='pending' and available_at<=now()) or (status='sending' and leased_until<now())
    order by available_at,created_at for update skip locked limit 1)
  returning * into result;
  return result;
end $$;

create or replace function public.iva_finish_job(p_id uuid, p_lease timestamptz, p_error text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  update public.iva_jobs set
    status = case when p_error is null then 'completed' when attempts>=max_attempts then 'dead' else 'pending' end,
    available_at = case when p_error is null then available_at else now()+make_interval(secs => least(3600, power(2,least(attempts,10))::integer*15)) end,
    leased_until=null, last_error=left(p_error,500), completed_at=case when p_error is null then now() else null end
  where id=p_id and status='processing' and leased_until=p_lease;
  get diagnostics changed = row_count;
  return changed=1;
end $$;
create or replace function public.iva_finish_outbox(p_id uuid, p_lease timestamptz, p_error text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  update public.iva_outbox set
    status = case when p_error is null then 'sent' when attempts>=max_attempts then 'dead' else 'pending' end,
    available_at = case when p_error is null then available_at else now()+make_interval(secs => least(3600, power(2,least(attempts,10))::integer*15)) end,
    leased_until=null, last_error=left(p_error,500), sent_at=case when p_error is null then now() else null end
  where id=p_id and status='sending' and leased_until=p_lease;
  get diagnostics changed = row_count;
  return changed=1;
end $$;

alter table public.iva_jobs enable row level security;
alter table public.iva_outbox enable row level security;
revoke all on public.iva_jobs, public.iva_outbox from anon, authenticated;
revoke all on function public.iva_claim_job(integer), public.iva_claim_outbox(integer) from public, anon, authenticated;
grant execute on function public.iva_claim_job(integer), public.iva_claim_outbox(integer) to service_role;
revoke all on function public.iva_finish_job(uuid,timestamptz,text), public.iva_finish_outbox(uuid,timestamptz,text) from public, anon, authenticated;
grant execute on function public.iva_finish_job(uuid,timestamptz,text), public.iva_finish_outbox(uuid,timestamptz,text) to service_role;
