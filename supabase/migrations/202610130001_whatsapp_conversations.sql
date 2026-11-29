-- Atendimento WhatsApp: sessões, mensagens protegidas e avaliação pós-atendimento.
create table if not exists public.whatsapp_conversations (
  id uuid primary key default gen_random_uuid(),
  channel text not null,
  participant_jid text not null,
  participant_name text,
  group_jid text,
  status text not null default 'open' check (status in ('open', 'closed')),
  close_reason text,
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz,
  message_count integer not null default 0,
  evaluation_token uuid not null default gen_random_uuid()
);
create index if not exists whatsapp_conversations_open_idx on public.whatsapp_conversations (status, last_message_at desc);
create index if not exists whatsapp_conversations_participant_idx on public.whatsapp_conversations (participant_jid, started_at desc);

create table if not exists public.whatsapp_conversation_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  content_encrypted text,
  message_type text,
  created_at timestamptz not null default now()
);
create index if not exists whatsapp_conversation_messages_idx on public.whatsapp_conversation_messages (conversation_id, created_at);

create table if not exists public.whatsapp_conversation_ratings (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.whatsapp_conversations(id) on delete cascade,
  token uuid not null unique,
  rating smallint check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
alter table public.whatsapp_conversations enable row level security;
alter table public.whatsapp_conversation_messages enable row level security;
alter table public.whatsapp_conversation_ratings enable row level security;
revoke all on public.whatsapp_conversations, public.whatsapp_conversation_messages, public.whatsapp_conversation_ratings from anon, authenticated;
