select public.iva_merge_whatsapp_conversation_context(
  '10000000-0000-4000-8000-000000000002',
  '{"participantCount":2,"pendingAction":"trail_details"}'::jsonb
);
do $$
declare c jsonb;
begin
  select context into c from public.whatsapp_conversations
   where id = '10000000-0000-4000-8000-000000000002';
  if c->>'activeTrailId' <> 'agenda-tombador' or (c->>'participantCount')::int <> 2 then
    raise exception 'state lost between processes: %', c;
  end if;
end $$;
delete from public.whatsapp_conversations where id = '10000000-0000-4000-8000-000000000002';
