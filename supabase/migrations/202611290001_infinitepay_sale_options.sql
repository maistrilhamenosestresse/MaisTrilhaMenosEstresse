-- Additive migration; apply only after backup and approval of the shared database.
alter table public.agendas add column if not exists infinitepay_options jsonb;
