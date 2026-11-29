do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;

create table public.whatsapp_conversations (
  id uuid primary key,
  channel text not null,
  participant_jid text not null,
  status text not null,
  context jsonb not null default '{}'::jsonb,
  last_message_at timestamptz not null default now()
);
