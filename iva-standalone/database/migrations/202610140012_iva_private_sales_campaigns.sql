-- Campanhas privadas: nunca executar envio sem consentimento comercial específico.
create table if not exists public.iva_commercial_consents (
  client_id uuid primary key references public.clients(id) on delete cascade,
  whatsapp_marketing boolean not null default false,
  source text not null,
  evidence_id text,
  consented_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.iva_sales_campaigns (
  id uuid primary key default gen_random_uuid(), agenda_id uuid not null references public.agendas(id),
  source_group_jid text not null, source_group_name text not null, requested_by text not null,
  status text not null default 'draft' check(status in ('draft','blocked','approved','paused','completed','cancelled')),
  requested_discount_percent numeric(5,2), requested_installments integer,
  activation_approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.iva_sales_campaign_audience (
  id uuid primary key default gen_random_uuid(), campaign_id uuid not null references public.iva_sales_campaigns(id) on delete cascade,
  client_id uuid references public.clients(id), whatsapp_jid text not null,
  eligibility text not null check(eligibility in ('eligible','unresolved','no_consent','revoked','frequency_blocked')),
  reason text, last_contact_at timestamptz, created_at timestamptz not null default now(), unique(campaign_id,whatsapp_jid)
);
alter table public.iva_commercial_consents enable row level security;
alter table public.iva_sales_campaigns enable row level security;
alter table public.iva_sales_campaign_audience enable row level security;
revoke all on public.iva_commercial_consents, public.iva_sales_campaigns, public.iva_sales_campaign_audience from anon, authenticated;
