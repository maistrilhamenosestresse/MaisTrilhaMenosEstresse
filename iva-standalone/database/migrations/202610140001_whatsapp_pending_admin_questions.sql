-- Perguntas de grupo aguardando resposta humana antes da intervenção da Iva.
create table if not exists public.whatsapp_pending_admin_questions (
  id uuid primary key default gen_random_uuid(),
  group_jid text not null,
  participant_jid text not null,
  participant_name text,
  external_message_id text not null unique,
  question_encrypted text not null,
  assistant_guidance_encrypted text,
  response_encrypted text,
  due_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'processing', 'answered', 'cancelled', 'failed')),
  attempt_count integer not null default 0,
  cancelled_by text,
  cancelled_at timestamptz,
  answered_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_pending_admin_questions_due_idx
  on public.whatsapp_pending_admin_questions (status, due_at);
create index if not exists whatsapp_pending_admin_questions_group_idx
  on public.whatsapp_pending_admin_questions (group_jid, status, created_at desc);

alter table public.whatsapp_pending_admin_questions enable row level security;
revoke all on public.whatsapp_pending_admin_questions from anon, authenticated;
