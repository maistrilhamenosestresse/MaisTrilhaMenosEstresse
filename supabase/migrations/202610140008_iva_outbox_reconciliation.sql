-- A lease that expires during a network send is ambiguous: never resend it automatically.
alter table public.iva_outbox drop constraint if exists iva_outbox_status_check;
update public.iva_outbox set status='accepted' where status='sent';
alter table public.iva_outbox add constraint iva_outbox_status_check
  check (status in ('pending','sending','accepted','uncertain','dead'));
alter table public.iva_outbox add column if not exists provider_message_id text;
alter table public.iva_outbox add column if not exists accepted_at timestamptz;
alter table public.iva_outbox add column if not exists delivery_status text
  not null default 'unknown' check (delivery_status in ('unknown','accepted','delivered','read','failed'));
update public.iva_outbox set delivery_status='accepted', accepted_at=coalesce(sent_at,now())
  where status='accepted' and delivery_status='unknown';

create or replace function public.iva_claim_outbox(p_lease_seconds integer default 90)
returns public.iva_outbox language plpgsql security definer set search_path = public as $$
declare result public.iva_outbox;
begin
  -- A crash may have happened after WA-AKG accepted the message.
  update public.iva_outbox set status='uncertain', leased_until=null,
    last_error='Lease expirado durante envio; reconciliar antes de reenviar'
  where status='sending' and leased_until<now();
  update public.iva_outbox set status='sending', attempts=attempts+1,
    leased_until=now()+make_interval(secs => greatest(10,least(p_lease_seconds,600)))
  where id = (select id from public.iva_outbox
    where status='pending' and available_at<=now()
    order by available_at,created_at for update skip locked limit 1)
  returning * into result;
  return result;
end $$;

create or replace function public.iva_resolve_outbox(
  p_id uuid, p_lease timestamptz, p_outcome text,
  p_provider_message_id text default null, p_error text default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  if p_outcome not in ('accepted','rejected','uncertain') then raise exception 'Invalid outcome'; end if;
  update public.iva_outbox set
    status=case when p_outcome='accepted' then 'accepted'
      when p_outcome='uncertain' then 'uncertain'
      when attempts>=max_attempts then 'dead' else 'pending' end,
    delivery_status=case when p_outcome='accepted' then 'accepted' else 'unknown' end,
    provider_message_id=case when p_outcome='accepted' then nullif(left(p_provider_message_id,180),'') else null end,
    accepted_at=case when p_outcome='accepted' then now() else null end,
    sent_at=case when p_outcome='accepted' then now() else null end,
    available_at=case when p_outcome='rejected' then now()+make_interval(secs => least(3600,power(2,least(attempts,10))::integer*15)) else available_at end,
    leased_until=null, last_error=left(p_error,500)
  where id=p_id and status='sending' and leased_until=p_lease;
  get diagnostics changed = row_count;
  return changed=1;
end $$;

-- Delivery callbacks may arrive after the worker lease is gone. Match only a known provider ID.
create or replace function public.iva_reconcile_outbox_receipt(p_provider_message_id text, p_status text)
returns integer language plpgsql security definer set search_path = public as $$
declare changed integer;
begin
  if p_provider_message_id is null or p_status not in ('delivered','read','failed') then return 0; end if;
  update public.iva_outbox set delivery_status=p_status
  where provider_message_id=p_provider_message_id and status='accepted'
    and delivery_status <> 'read';
  get diagnostics changed = row_count;
  return changed;
end $$;

revoke all on function public.iva_resolve_outbox(uuid,timestamptz,text,text,text),
  public.iva_reconcile_outbox_receipt(text,text) from public, anon, authenticated;
revoke all on function public.iva_finish_outbox(uuid,timestamptz,text) from service_role;
grant execute on function public.iva_resolve_outbox(uuid,timestamptz,text,text,text),
  public.iva_reconcile_outbox_receipt(text,text) to service_role;
