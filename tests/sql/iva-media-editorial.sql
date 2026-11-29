\set ON_ERROR_STOP on
begin;
insert into public.agendas(id) values ('10000000-0000-0000-0000-000000000001');
insert into public.iva_editorial_drafts(source_agenda_id,title,caption,format,media_provenance,created_by)
values ('10000000-0000-0000-0000-000000000001','Serra Azul','Legenda baseada em dados reais','feed','real_authorized','00000000-0000-0000-0000-000000000001');
do $$ declare item uuid; ok boolean; begin
  select id into item from public.iva_editorial_drafts limit 1;
  if public.iva_approve_editorial_draft(item,'00000000-0000-0000-0000-000000000001') then raise exception 'self approval allowed'; end if;
  ok:=public.iva_approve_editorial_draft(item,'00000000-0000-0000-0000-000000000002');
  if not ok or (select status from public.iva_editorial_drafts where id=item)<>'approved' then raise exception 'independent approval failed'; end if;
end $$;
insert into public.iva_media_jobs(idempotency_key,kind,payload,created_by,approved_by,approved_at)
values ('media:test:wan22','comfyui_wan22_video','{"plan":{"title":"Serra"},"workflow":{"1":{}}}',
 '00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002',now());
do $$ declare job public.iva_media_jobs; ok boolean; begin
  job:=public.iva_claim_media_job(600);
  if job.id is null or job.attempts<>1 then raise exception 'media claim failed'; end if;
  ok:=public.iva_finish_media_job(job.id,job.leased_until,'prompt-test','{"state":"submitted"}',null);
  if not ok or (select status from public.iva_media_jobs where id=job.id)<>'completed' then raise exception 'media finish failed'; end if;
end $$;
rollback;
