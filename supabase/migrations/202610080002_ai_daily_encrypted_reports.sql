-- Relatórios diários e conteúdo criptografado pela aplicação.
alter table public.ai_assistant_settings
  add column if not exists daily_report_time time not null default '09:00',
  add column if not exists last_daily_report_date date;

alter table public.ai_operational_events
  add column if not exists content_encrypted text;
