\set ON_ERROR_STOP on
begin;
insert into public.iva_outbox(idempotency_key,channel,target,payload)
values ('wa:test:accepted-1','whatsapp','test@g.us','{}'),
 ('wa:test:uncertain-1','whatsapp','test@g.us','{}');
do $$ declare task public.iva_outbox; ok boolean; begin
  task := public.iva_claim_outbox(90);
  ok := public.iva_resolve_outbox(task.id,task.leased_until,'accepted','provider-id-1',null);
  if not ok or (select status from public.iva_outbox where id=task.id)<>'accepted' then raise exception 'acceptance failed'; end if;
  if public.iva_reconcile_outbox_receipt('provider-id-1','delivered')<>1 then raise exception 'receipt match failed'; end if;
  if (select delivery_status from public.iva_outbox where id=task.id)<>'delivered' then raise exception 'delivery status failed'; end if;
  task := public.iva_claim_outbox(90);
  update public.iva_outbox set leased_until=now()-interval '1 second' where id=task.id;
  perform public.iva_claim_outbox(90);
  if (select status from public.iva_outbox where id=task.id)<>'uncertain' then raise exception 'stale send was retried'; end if;
  if (select attempts from public.iva_outbox where id=task.id)<>1 then raise exception 'duplicate attempt'; end if;
  if public.iva_reconcile_outbox_receipt('unknown-id','read')<>0 then raise exception 'unmatched receipt'; end if;
end $$;
rollback;
