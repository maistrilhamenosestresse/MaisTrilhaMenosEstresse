delete from public.whatsapp_conversations where id = '10000000-0000-4000-8000-000000000002';
insert into public.whatsapp_conversations(id, channel, participant_jid, status, context)
values ('10000000-0000-4000-8000-000000000002', 'test', 'test', 'open', '{}'::jsonb);
select public.iva_merge_whatsapp_conversation_context(
  '10000000-0000-4000-8000-000000000002',
  '{"activeTrailId":"agenda-tombador","activeTrailTitle":"Cachoeira do Tombador"}'::jsonb
);
