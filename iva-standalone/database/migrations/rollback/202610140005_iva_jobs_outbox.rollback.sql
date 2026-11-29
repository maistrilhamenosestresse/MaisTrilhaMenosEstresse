drop function if exists public.iva_finish_outbox(uuid, timestamptz, text);
drop function if exists public.iva_finish_job(uuid, timestamptz, text);
drop function if exists public.iva_claim_outbox(integer);
drop function if exists public.iva_claim_job(integer);
drop table if exists public.iva_outbox;
drop table if exists public.iva_jobs;
