\set ON_ERROR_STOP on
begin;
insert into public.iva_outbox(idempotency_key,channel,target,payload,status)
values ('wa:test:review-1','whatsapp','test@g.us','{}','uncertain'),
       ('wa:test:review-2','whatsapp','test@g.us','{}','uncertain');
do $$ declare item uuid; ok boolean; begin
  select id into item from public.iva_outbox where idempotency_key='wa:test:review-1';
  ok := public.iva_review_uncertain_outbox(item,'00000000-0000-0000-0000-000000000001','observed_sent','Encontrei no histórico WA-AKG','provider-123');
  if not ok or (select status from public.iva_outbox where id=item)<>'accepted' then raise exception 'review failed'; end if;
  if public.iva_review_uncertain_outbox(item,'00000000-0000-0000-0000-000000000001','not_found','Outra tentativa',null) then raise exception 'duplicate review'; end if;
  if (select count(*) from public.iva_outbox_reviews where outbox_id=item)<>1 then raise exception 'audit missing'; end if;
  select id into item from public.iva_outbox where idempotency_key='wa:test:review-2';
  ok := public.iva_review_uncertain_outbox(item,'00000000-0000-0000-0000-000000000001','not_found','Conferido no histórico',null);
  if not ok or (select status from public.iva_outbox where id=item)<>'dead' then raise exception 'not-found must not retry'; end if;
end $$;
rollback;
