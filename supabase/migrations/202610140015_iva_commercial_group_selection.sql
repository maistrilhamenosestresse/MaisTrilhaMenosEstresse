-- Seleção persistente do grupo comercial. O JID somente pode ser gravado depois
-- de ser validado contra a sessão WA-AKG pelo backend administrativo.
create table if not exists public.iva_commercial_group_selection (
  scope text primary key default 'default' check (scope = 'default'),
  group_jid text not null check (group_jid ~ '^[0-9]{10,20}@g\.us$'),
  group_name text not null,
  participant_count integer check (participant_count is null or participant_count >= 0),
  selected_by uuid not null,
  verified_at timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.iva_commercial_group_selection enable row level security;
revoke all on public.iva_commercial_group_selection from anon, authenticated;

