-- Funil de interesse iniciado pelo cliente; não autoriza mensagens automáticas.
create table if not exists public.iva_commercial_leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  agenda_id uuid references public.agendas(id) on delete set null,
  source text not null check (source in ('whatsapp_inbound','site_inbound')),
  stage text not null default 'interested' check (stage in ('interested','qualified','checkout_opened','booked','closed')),
  consented_followup boolean not null default false,
  last_inbound_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (client_id,agenda_id,source)
);
create index if not exists iva_commercial_leads_stage_idx on public.iva_commercial_leads(stage,updated_at);
alter table public.iva_commercial_leads enable row level security;
revoke all on public.iva_commercial_leads from anon, authenticated;
create or replace function public.iva_record_inbound_interest(p_client_id uuid, p_agenda_id uuid, p_followup boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare result uuid;
begin
  insert into public.iva_commercial_leads(client_id,agenda_id,source,stage,consented_followup)
  values (p_client_id,p_agenda_id,'whatsapp_inbound','interested',p_followup)
  on conflict (client_id,agenda_id,source) do update set
    last_inbound_at=now(), updated_at=now(),
    consented_followup=public.iva_commercial_leads.consented_followup or excluded.consented_followup
  returning id into result;
  return result;
end $$;
revoke all on function public.iva_record_inbound_interest(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.iva_record_inbound_interest(uuid,uuid,boolean) to service_role;
