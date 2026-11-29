-- Assistente operacional: WhatsApp, eventos do site, relatorios e auditoria.
create table if not exists public.ai_assistant_settings (
  id boolean primary key default true check (id), enabled boolean not null default false,
  monitoring_enabled boolean not null default false, wa_session_id text,
  monitored_group_jid text, admin_phone text, admin_group_jid text,
  command_prefix text not null default 'IA', timezone text not null default 'America/Sao_Paulo',
  weekly_report_day smallint not null default 1 check (weekly_report_day between 0 and 6),
  weekly_report_hour smallint not null default 9 check (weekly_report_hour between 0 and 23),
  retention_days integer not null default 180 check (retention_days between 7 and 730),
  notify_purchase boolean not null default true, notify_support boolean not null default true,
  notify_comment boolean not null default true, updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.ai_assistant_settings (id) values (true) on conflict (id) do nothing;
create table if not exists public.ai_operational_events (
  id uuid primary key default gen_random_uuid(), source text not null,
  event_type text not null, external_id text, actor_id text, actor_name text,
  group_jid text, content text, metadata jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(), created_at timestamptz not null default now(),
  unique (source, event_type, external_id)
);
create index if not exists ai_operational_events_time_idx on public.ai_operational_events (occurred_at desc);
create index if not exists ai_operational_events_group_time_idx on public.ai_operational_events (group_jid, occurred_at desc);
create table if not exists public.ai_group_participants (
  group_jid text not null, participant_jid text not null, display_name text,
  first_seen_at timestamptz not null default now(), last_seen_at timestamptz not null default now(),
  message_count bigint not null default 0, reaction_count bigint not null default 0,
  last_message_excerpt text, metadata jsonb not null default '{}'::jsonb,
  primary key (group_jid, participant_jid)
);
create table if not exists public.ai_assistant_reports (
  id uuid primary key default gen_random_uuid(), report_type text not null,
  period_start timestamptz not null, period_end timestamptz not null,
  summary text not null, metrics jsonb not null default '{}'::jsonb,
  delivered_at timestamptz, delivery_error text, created_at timestamptz not null default now(),
  unique (report_type, period_start, period_end)
);
create table if not exists public.ai_assistant_actions (
  id uuid primary key default gen_random_uuid(), requested_by text, channel text not null,
  command text not null, action_type text not null, status text not null,
  result_summary text, metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), completed_at timestamptz
);
alter table public.ai_assistant_settings enable row level security;
alter table public.ai_operational_events enable row level security;
alter table public.ai_group_participants enable row level security;
alter table public.ai_assistant_reports enable row level security;
alter table public.ai_assistant_actions enable row level security;
revoke all on public.ai_assistant_settings, public.ai_operational_events, public.ai_group_participants, public.ai_assistant_reports, public.ai_assistant_actions from anon, authenticated;
