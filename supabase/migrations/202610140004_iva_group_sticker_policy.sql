-- Aditivo e inerte por padrão: não ativa bloqueios nem altera grupos existentes.
create table if not exists public.iva_group_policies (
  group_jid text primary key check (group_jid ~ '^[0-9]+@g[.]us$'),
  sticker_policy text not null default 'allow' check (sticker_policy in ('allow','block','allow_admins','allowlist')),
  sticker_allowlist text[] not null default '{}',
  sticker_notice_cooldown_seconds integer not null default 300 check (sticker_notice_cooldown_seconds between 60 and 3600),
  updated_by text,
  updated_at timestamptz not null default now()
);
create table if not exists public.iva_group_sticker_actions (
  id uuid primary key default gen_random_uuid(),
  group_jid text not null references public.iva_group_policies(group_jid) on delete cascade,
  external_message_id text not null,
  sender_jid text not null,
  decision text not null check (decision in ('allow','warn')),
  reason text not null,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (group_jid, external_message_id)
);
create index if not exists iva_group_sticker_actions_recent_idx on public.iva_group_sticker_actions(group_jid, notified_at desc);
alter table public.iva_group_policies enable row level security;
alter table public.iva_group_sticker_actions enable row level security;
revoke all on public.iva_group_policies, public.iva_group_sticker_actions from anon, authenticated;
notify pgrst, 'reload schema';
