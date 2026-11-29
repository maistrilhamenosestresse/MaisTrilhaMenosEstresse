create table if not exists public.game_reward_claims (
  id uuid primary key default gen_random_uuid(),
  session_id text not null unique,
  coupon_code text not null unique,
  discount_percent integer not null check (discount_percent between 1 and 50),
  valid_until timestamptz not null,
  play_seconds integer not null check (play_seconds between 20 and 7200),
  status text not null default 'active' check (status in ('active','redeemed','expired','cancelled')),
  redeemed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.game_reward_claims enable row level security;
revoke all on public.game_reward_claims from anon, authenticated;
create index if not exists game_reward_claims_coupon_idx on public.game_reward_claims(coupon_code,status,valid_until);
