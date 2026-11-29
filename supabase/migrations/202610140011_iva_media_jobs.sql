-- Heavy audiovisual work is isolated from the WhatsApp outbox.
create table if not exists public.iva_media_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  kind text not null check (kind in ('comfyui_wan22_video','voice_benchmark')),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','processing','completed','failed','cancelled')),
  attempts integer not null default 0,
  max_attempts integer not null default 2 check (max_attempts between 1 and 5),
  available_at timestamptz not null default now(),
  leased_until timestamptz,
  external_job_id text,
  output jsonb,
  last_error text,
  created_by uuid not null,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists iva_media_jobs_claim_idx on public.iva_media_jobs(available_at,created_at)
  where status in ('pending','processing');
alter table public.iva_media_jobs enable row level security;
revoke all on public.iva_media_jobs from anon,authenticated;

create or replace function public.iva_claim_media_job(p_lease_seconds integer default 600)
returns public.iva_media_jobs language plpgsql security definer set search_path=public as $$
declare result public.iva_media_jobs;
begin
  update public.iva_media_jobs set status='failed',leased_until=null,last_error='Lease expirado; revisão necessária'
  where status='processing' and leased_until<now();
  update public.iva_media_jobs set status='processing',attempts=attempts+1,
    leased_until=now()+make_interval(secs=>greatest(60,least(p_lease_seconds,1800)))
  where id=(select id from public.iva_media_jobs where status='pending' and approved_at is not null
    and available_at<=now() order by available_at,created_at for update skip locked limit 1)
  returning * into result;
  return result;
end $$;

create or replace function public.iva_finish_media_job(p_id uuid,p_lease timestamptz,p_external_id text,p_output jsonb,p_error text default null)
returns boolean language plpgsql security definer set search_path=public as $$
declare changed integer;
begin
  update public.iva_media_jobs set status=case when p_error is null then 'completed' else 'failed' end,
    external_job_id=left(p_external_id,180),output=case when p_error is null then p_output else null end,
    last_error=left(p_error,500),leased_until=null,completed_at=case when p_error is null then now() else null end
  where id=p_id and status='processing' and leased_until=p_lease;
  get diagnostics changed=row_count;
  return changed=1;
end $$;
revoke all on function public.iva_claim_media_job(integer),public.iva_finish_media_job(uuid,timestamptz,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.iva_claim_media_job(integer),public.iva_finish_media_job(uuid,timestamptz,text,jsonb,text) to service_role;
