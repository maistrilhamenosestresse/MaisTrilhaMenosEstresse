alter table public.whatsapp_conversations add column if not exists context jsonb not null default '{}'::jsonb;
