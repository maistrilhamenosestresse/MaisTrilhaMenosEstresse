begin;

create table if not exists public.inea_signing_campaigns (
  id uuid primary key default gen_random_uuid(),
  agenda_id uuid references public.agendas(id) on delete set null,
  title text not null,
  guide_name text not null,
  guide_registration text,
  visit_date date not null,
  max_signatures integer not null default 19 check (max_signatures between 1 and 19),
  token_hash text not null unique,
  active boolean not null default true,
  expires_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.inea_visitor_signatures (
  id uuid primary key,
  campaign_id uuid not null references public.inea_signing_campaigns(id) on delete cascade,
  client_id uuid references public.clients(id) on delete set null,
  full_name text not null,
  email text not null,
  rg text not null,
  cpf text not null,
  cpf_digits text not null check (cpf_digits ~ '^[0-9]{11}$'),
  phone text not null,
  signature_key text not null,
  signed_pdf_key text not null,
  document_version text not null,
  document_hash text not null,
  source_document_hash text not null,
  signed_pdf_sha256 text not null,
  signed_at timestamptz not null,
  ip_hash text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  unique (campaign_id, cpf_digits, document_version)
);

create index if not exists inea_campaigns_visit_date_idx
  on public.inea_signing_campaigns(visit_date desc, created_at desc);
create index if not exists inea_signatures_campaign_idx
  on public.inea_visitor_signatures(campaign_id, signed_at);
create index if not exists inea_signatures_client_idx
  on public.inea_visitor_signatures(client_id, signed_at desc);

alter table public.inea_signing_campaigns enable row level security;
alter table public.inea_visitor_signatures enable row level security;

revoke all on public.inea_signing_campaigns from anon, authenticated;
revoke all on public.inea_visitor_signatures from anon, authenticated;

create or replace function public.register_inea_visitor_signature(
  p_id uuid,
  p_campaign_id uuid,
  p_campaign_token_hash text,
  p_client_id uuid,
  p_full_name text,
  p_email text,
  p_rg text,
  p_cpf text,
  p_cpf_digits text,
  p_phone text,
  p_signature_key text,
  p_signed_pdf_key text,
  p_document_version text,
  p_document_hash text,
  p_source_document_hash text,
  p_signed_pdf_sha256 text,
  p_signed_at timestamptz,
  p_ip_hash text,
  p_user_agent text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_campaign public.inea_signing_campaigns%rowtype;
  v_count integer;
begin
  select * into v_campaign
  from public.inea_signing_campaigns
  where id = p_campaign_id
    and token_hash = p_campaign_token_hash
  for update;

  if v_campaign.id is null then
    raise exception 'Convite do INEA inválido';
  end if;
  if not v_campaign.active or v_campaign.expires_at <= now() then
    raise exception 'Este convite do INEA está encerrado';
  end if;

  select count(*) into v_count
  from public.inea_visitor_signatures
  where campaign_id = p_campaign_id;
  if v_count >= v_campaign.max_signatures then
    raise exception 'O limite de assinaturas desta saída foi atingido';
  end if;

  if exists (
    select 1 from public.inea_visitor_signatures
    where campaign_id = p_campaign_id
      and cpf_digits = p_cpf_digits
      and document_version = p_document_version
  ) then
    raise exception 'Este participante já assinou o termo desta saída';
  end if;

  insert into public.inea_visitor_signatures (
    id, campaign_id, client_id, full_name, email, rg, cpf, cpf_digits, phone,
    signature_key, signed_pdf_key, document_version, document_hash,
    source_document_hash, signed_pdf_sha256, signed_at, ip_hash, user_agent
  ) values (
    p_id, p_campaign_id, p_client_id, left(trim(p_full_name), 150),
    lower(left(trim(p_email), 254)), left(trim(p_rg), 40), left(trim(p_cpf), 20),
    p_cpf_digits, left(trim(p_phone), 30), p_signature_key, p_signed_pdf_key,
    p_document_version, p_document_hash, p_source_document_hash,
    p_signed_pdf_sha256, p_signed_at, p_ip_hash, left(p_user_agent, 500)
  );

  return p_id;
end;
$$;

revoke all on function public.register_inea_visitor_signature(
  uuid,uuid,text,uuid,text,text,text,text,text,text,text,text,text,text,text,text,timestamptz,text,text
) from public, anon, authenticated;
grant execute on function public.register_inea_visitor_signature(
  uuid,uuid,text,uuid,text,text,text,text,text,text,text,text,text,text,text,text,timestamptz,text,text
) to service_role;

commit;
