-- Identidade WhatsApp, gamificação auditável e indicação/afiliado.
create table if not exists public.whatsapp_client_identities (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  phone_e164 text not null unique check (phone_e164 ~ '^55[1-9][0-9]{10,11}$'),
  whatsapp_jid text unique,
  verified_at timestamptz,
  consented_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists whatsapp_client_identities_client_idx on public.whatsapp_client_identities(client_id);
create table if not exists public.whatsapp_identity_challenges (
  phone_e164 text primary key check (phone_e164 ~ '^55[1-9][0-9]{10,11}$'),
  code_hash text not null, expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.loyalty_event_ledger (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  event_key text not null unique, event_type text not null,
  points_delta integer not null default 0, experience_delta integer not null default 0,
  description text not null, metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists loyalty_event_ledger_ranking_idx on public.loyalty_event_ledger(client_id, created_at desc);

create table if not exists public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique references public.clients(id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{6,16}$'),
  active boolean not null default true, created_at timestamptz not null default now()
);
create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  referral_code_id uuid not null references public.referral_codes(id) on delete restrict,
  referred_client_id uuid unique references public.clients(id) on delete set null,
  referred_phone_e164 text,
  status text not null default 'registered' check (status in ('registered','qualified','rewarded','cancelled')),
  first_purchase_at timestamptz, commission_amount numeric(12,2) not null default 0,
  discount_points integer not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists referrals_code_status_idx on public.referrals(referral_code_id, status);

alter table public.ai_assistant_settings
  add column if not exists voice_replies_enabled boolean not null default false,
  add column if not exists bot_public_name text not null default 'Mais Trilha';

alter table public.whatsapp_client_identities enable row level security;
alter table public.whatsapp_identity_challenges enable row level security;
alter table public.loyalty_event_ledger enable row level security;
alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
revoke all on public.whatsapp_client_identities, public.whatsapp_identity_challenges, public.loyalty_event_ledger, public.referral_codes, public.referrals from anon, authenticated;

create or replace function public.award_loyalty_event(
  p_client_id uuid, p_event_key text, p_event_type text, p_points integer, p_experience integer, p_description text, p_metadata jsonb default '{}'::jsonb
) returns boolean language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_points < 0 or p_experience < 0 or p_points > 100000 or p_experience > 100000 then raise exception 'Pontuação inválida'; end if;
  insert into public.loyalty_event_ledger(client_id,event_key,event_type,points_delta,experience_delta,description,metadata)
  values(p_client_id,p_event_key,p_event_type,p_points,p_experience,left(p_description,240),p_metadata)
  on conflict(event_key) do nothing returning id into v_id;
  if v_id is null then return false; end if;
  update public.clients set pontos=coalesce(pontos,0)+p_points, experiencia=coalesce(experiencia,0)+p_experience, updated_at=now() where id=p_client_id;
  if p_points <> 0 then insert into public.points_transactions(client_id,points,description,provider_payment_id) values(p_client_id,p_points,left(p_description,240),'LOYALTY:'||p_event_key) on conflict(provider_payment_id,description) do nothing; end if;
  if p_experience <> 0 then insert into public.experience_transactions(client_id,experience,description) values(p_client_id,p_experience,left(p_description,240)); end if;
  return true;
end; $$;
revoke all on function public.award_loyalty_event(uuid,text,text,integer,integer,text,jsonb) from public, anon, authenticated;
grant execute on function public.award_loyalty_event(uuid,text,text,integer,integer,text,jsonb) to service_role;
