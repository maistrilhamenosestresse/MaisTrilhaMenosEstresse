-- Drafts only. Approval is recorded, but this migration grants no publish operation.
create table if not exists public.iva_editorial_drafts (
  id uuid primary key default gen_random_uuid(),
  source_agenda_id uuid references public.agendas(id) on delete set null,
  title text not null check (char_length(title) between 3 and 180),
  caption text not null check (char_length(caption) between 10 and 2200),
  format text not null check (format in ('feed','reel','story')),
  media_provenance text not null check (media_provenance in ('real_authorized','synthetic_labeled','none')),
  media_url text,
  scheduled_for timestamptz,
  status text not null default 'draft' check (status in ('draft','approved','archived')),
  created_by uuid not null,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.iva_editorial_drafts enable row level security;
revoke all on public.iva_editorial_drafts from anon, authenticated;
create or replace function public.iva_approve_editorial_draft(p_id uuid,p_reviewer uuid)
returns boolean language plpgsql security definer set search_path=public as $$
declare changed integer;
begin
  if p_reviewer is null then raise exception 'Reviewer required'; end if;
  update public.iva_editorial_drafts set status='approved',approved_by=p_reviewer,approved_at=now()
  where id=p_id and status='draft' and created_by<>p_reviewer;
  get diagnostics changed=row_count;
  return changed=1;
end $$;
revoke all on function public.iva_approve_editorial_draft(uuid,uuid) from public,anon,authenticated;
grant execute on function public.iva_approve_editorial_draft(uuid,uuid) to service_role;
