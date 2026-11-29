begin;

insert into public.whatsapp_conversations (
  id, channel, participant_jid, status, context
) values (
  '10000000-0000-4000-8000-000000000001',
  '5511999999999@s.whatsapp.net',
  '5511999999999@s.whatsapp.net',
  'open',
  '{}'::jsonb
);

select public.iva_merge_whatsapp_conversation_context(
  '10000000-0000-4000-8000-000000000001',
  '{"activeTrailId":"agenda-tombador","activeTrailTitle":"Cachoeira do Tombador"}'::jsonb
);
select public.iva_merge_whatsapp_conversation_context(
  '10000000-0000-4000-8000-000000000001',
  '{"participantCount":2,"pendingAction":"trail_details"}'::jsonb
);

do $$
declare c jsonb;
begin
  select context into c from public.whatsapp_conversations
   where id = '10000000-0000-4000-8000-000000000001';
  if c->>'activeTrailId' <> 'agenda-tombador' or (c->>'participantCount')::int <> 2 then
    raise exception 'context merge lost state: %', c;
  end if;
end $$;

rollback;
