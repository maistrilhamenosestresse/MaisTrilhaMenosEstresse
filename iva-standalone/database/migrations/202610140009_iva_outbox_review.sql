-- Human reconciliation is terminal for ambiguous sends; it never resends.
create table if not exists public.iva_outbox_reviews (
  id uuid primary key default gen_random_uuid(),
  outbox_id uuid not null references public.iva_outbox(id),
  reviewer_id uuid not null,
  decision text not null check (decision in ('observed_sent','not_found')),
  provider_message_id text,
  note text not null check (char_length(note) between 8 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists iva_outbox_reviews_item_idx on public.iva_outbox_reviews(outbox_id,created_at desc);
alter table public.iva_outbox_reviews enable row level security;
revoke all on public.iva_outbox_reviews from anon, authenticated;

create or replace function public.iva_review_uncertain_outbox(
  p_id uuid, p_reviewer uuid, p_decision text, p_note text,
  p_provider_message_id text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  if p_reviewer is null or p_decision not in ('observed_sent','not_found')
    or char_length(trim(coalesce(p_note,''))) not between 8 and 1000 then
    raise exception 'Invalid review';
  end if;
  if p_provider_message_id is not null and (p_provider_message_id !~ '^[A-Za-z0-9._:-]{5,180}$') then
    raise exception 'Invalid provider ID';
  end if;
  update public.iva_outbox set
    status=case when p_decision='observed_sent' then 'accepted' else 'dead' end,
    delivery_status=case when p_decision='observed_sent' then 'accepted' else 'unknown' end,
    provider_message_id=case when p_decision='observed_sent' then p_provider_message_id else null end,
    accepted_at=case when p_decision='observed_sent' then now() else null end,
    last_error=case when p_decision='not_found' then 'Revisado manualmente: não encontrado; sem reenvio' else null end
  where id=p_id and status='uncertain';
  get diagnostics changed = row_count;
  if changed=0 then return false; end if;
  insert into public.iva_outbox_reviews(outbox_id,reviewer_id,decision,provider_message_id,note)
    values (p_id,p_reviewer,p_decision,p_provider_message_id,trim(p_note));
  return true;
end $$;
revoke all on function public.iva_review_uncertain_outbox(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.iva_review_uncertain_outbox(uuid,uuid,text,text,text) to service_role;
