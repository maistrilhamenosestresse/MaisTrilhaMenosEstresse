\set ON_ERROR_STOP on
begin;
insert into public.clients(id) values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
insert into public.agendas(id) values ('10000000-0000-0000-0000-000000000001');

insert into public.iva_jobs(idempotency_key,kind,payload)
values ('wa:test:message1','inbound_message','{"ciphertext":"fake-test-payload"}');
do $$ declare task public.iva_jobs; ok boolean; begin
  task := public.iva_claim_job(90);
  if task.idempotency_key <> 'wa:test:message1' or task.attempts <> 1 then raise exception 'job claim failed'; end if;
  ok := public.iva_finish_job(task.id,task.leased_until,'temporary failure');
  if not ok then raise exception 'job retry failed'; end if;
  update public.iva_jobs set available_at=now()-interval '1 second' where id=task.id;
  task := public.iva_claim_job(90);
  if task.attempts <> 2 then raise exception 'job was not retried'; end if;
  ok := public.iva_finish_job(task.id,task.leased_until,null);
  if not ok or (select status from public.iva_jobs where id=task.id)<>'completed' then raise exception 'job completion failed'; end if;
end $$;

insert into public.iva_outbox(idempotency_key,channel,target,payload)
values ('wa:test:reply1','internal','local-only','{"ciphertext":"fake-test-payload"}');
do $$ declare task public.iva_outbox; ok boolean; begin
  task := public.iva_claim_outbox(90);
  if task.idempotency_key <> 'wa:test:reply1' then raise exception 'outbox claim failed'; end if;
  ok := public.iva_resolve_outbox(task.id,task.leased_until,'accepted','local-test-id',null);
  if not ok or (select status from public.iva_outbox where id=task.id)<>'accepted' then raise exception 'outbox completion failed'; end if;
end $$;

insert into public.iva_memory_consents(client_id,preferences) values
 ('00000000-0000-0000-0000-000000000001',true),('00000000-0000-0000-0000-000000000002',false);
insert into public.iva_memories(client_id,scope,category,memory_key,value_encrypted,source) values
 ('00000000-0000-0000-0000-000000000001','individual','preference','ritmo','ciphertext','declared');
do $$ begin
  if (select count(*) from public.iva_memories where client_id='00000000-0000-0000-0000-000000000002')<>0 then raise exception 'memory isolation failed'; end if;
end $$;
do $$ begin
  if has_table_privilege('anon','public.iva_memories','SELECT') or
     has_table_privilege('authenticated','public.iva_jobs','SELECT') or
     has_function_privilege('anon','public.iva_claim_job(integer)','EXECUTE') then
    raise exception 'MCP/queue privilege exposed';
  end if;
end $$;

do $$ declare lead uuid; begin
  lead := public.iva_record_inbound_interest('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',false);
  update public.iva_commercial_leads set stage='qualified' where id=lead;
  perform public.iva_record_inbound_interest('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',true);
  if (select stage from public.iva_commercial_leads where id=lead)<>'qualified' then raise exception 'stage downgraded'; end if;
  if not (select consented_followup from public.iva_commercial_leads where id=lead) then raise exception 'followup consent missing'; end if;
  if (select count(*) from public.iva_commercial_leads)<>1 then raise exception 'lead duplicated'; end if;
end $$;
rollback;
