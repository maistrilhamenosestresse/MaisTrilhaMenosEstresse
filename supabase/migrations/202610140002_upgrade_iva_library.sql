-- Upgrade incremental da fila criada anteriormente para o modelo IVa 1.0.
do $$
begin
  if to_regclass('public.iva_pending_questions') is null and to_regclass('public.whatsapp_pending_admin_questions') is not null then
    alter table public.whatsapp_pending_admin_questions rename to iva_pending_questions;
  end if;
end $$;

alter table public.iva_pending_questions
  add column if not exists intent text,
  add column if not exists target_admin_id text,
  add column if not exists confidence numeric(5,4),
  add column if not exists context_json jsonb not null default '{}'::jsonb,
  add column if not exists resolved_by text,
  add column if not exists resolution_message_id text,
  add column if not exists claimed_at timestamptz;

alter table public.iva_pending_questions drop constraint if exists whatsapp_pending_admin_questions_status_check;
alter table public.iva_pending_questions drop constraint if exists iva_pending_questions_status_check;
alter table public.iva_pending_questions add constraint iva_pending_questions_status_check
  check (status in ('pending', 'processing', 'answered', 'responded', 'cancelled', 'escalated', 'failed'));

drop index if exists public.whatsapp_pending_admin_questions_due_idx;
drop index if exists public.whatsapp_pending_admin_questions_group_idx;
create index if not exists iva_pending_questions_due_idx on public.iva_pending_questions (status, due_at);
create index if not exists iva_pending_questions_group_idx on public.iva_pending_questions (group_jid, status, created_at desc);

create or replace function public.claim_due_iva_questions(p_limit integer default 20)
returns setof public.iva_pending_questions
language sql security definer set search_path = public
as $$
  with candidates as (
    select id from public.iva_pending_questions
    where status = 'pending' and due_at <= now()
    order by due_at asc for update skip locked
    limit greatest(1, least(coalesce(p_limit, 20), 100))
  )
  update public.iva_pending_questions q
  set status = 'processing', attempt_count = q.attempt_count + 1, claimed_at = now(), updated_at = now()
  from candidates where q.id = candidates.id returning q.*;
$$;

revoke all on function public.claim_due_iva_questions(integer) from public, anon, authenticated;
grant execute on function public.claim_due_iva_questions(integer) to service_role;

notify pgrst, 'reload schema';
