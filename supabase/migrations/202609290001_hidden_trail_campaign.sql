begin;

create table if not exists public.hidden_trail_campaigns (
  id uuid primary key default gen_random_uuid(),
  agenda_id uuid not null references public.agendas(id) on delete restrict,
  active boolean not null default false,
  redemption_limit integer not null check (redemption_limit between 1 and 100000),
  discount_label text not null default 'desconto especial',
  contact_name text not null,
  whatsapp_number text not null,
  whatsapp_message text not null default 'Achei a trilha escondida e quero meu desconto!',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists hidden_trail_single_active_idx
  on public.hidden_trail_campaigns ((active)) where active = true;

create table if not exists public.hidden_trail_claims (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.hidden_trail_campaigns(id) on delete restrict,
  claim_code text not null unique,
  ip_hash text not null,
  user_agent text,
  person_name text,
  status text not null default 'found' check (status in ('found','contacted','redeemed','cancelled')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create index if not exists hidden_trail_claims_campaign_idx
  on public.hidden_trail_claims (campaign_id, created_at desc);

alter table public.hidden_trail_campaigns enable row level security;
alter table public.hidden_trail_claims enable row level security;
revoke all on public.hidden_trail_campaigns, public.hidden_trail_claims from anon, authenticated;

create or replace function public.claim_hidden_trail(p_ip_hash text, p_user_agent text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_campaign public.hidden_trail_campaigns%rowtype;
  v_count integer;
  v_code text;
  v_claim uuid;
begin
  select * into v_campaign from public.hidden_trail_campaigns where active = true limit 1 for update;
  if v_campaign.id is null then return jsonb_build_object('available', false, 'reason', 'inactive'); end if;
  select count(*) into v_count from public.hidden_trail_claims where campaign_id = v_campaign.id and status <> 'cancelled';
  if v_count >= v_campaign.redemption_limit then return jsonb_build_object('available', false, 'reason', 'exhausted'); end if;
  select claim_code, id into v_code, v_claim from public.hidden_trail_claims
    where campaign_id = v_campaign.id and ip_hash = p_ip_hash and status <> 'cancelled' order by created_at desc limit 1;
  if v_code is null then
    v_code := 'MT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    insert into public.hidden_trail_claims(campaign_id, claim_code, ip_hash, user_agent)
      values(v_campaign.id, v_code, p_ip_hash, left(p_user_agent, 500)) returning id into v_claim;
  end if;
  return jsonb_build_object('available', true, 'claimId', v_claim, 'claimCode', v_code,
    'agendaId', v_campaign.agenda_id, 'contactName', v_campaign.contact_name,
    'whatsappNumber', v_campaign.whatsapp_number, 'message', v_campaign.whatsapp_message,
    'discountLabel', v_campaign.discount_label);
end;
$$;

revoke all on function public.claim_hidden_trail(text,text) from public, anon, authenticated;
grant execute on function public.claim_hidden_trail(text,text) to service_role;

commit;
