-- Merge atômico de contexto para preservar o estado quando mensagens são
-- processadas por instâncias diferentes ou chegam quase simultaneamente.
create or replace function public.iva_merge_whatsapp_conversation_context(
  p_conversation_id uuid,
  p_patch jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  merged jsonb;
begin
  update public.whatsapp_conversations
     set context = coalesce(context, '{}'::jsonb) || coalesce(p_patch, '{}'::jsonb),
         last_message_at = now()
   where id = p_conversation_id
   returning context into merged;
  return merged;
end;
$$;

revoke all on function public.iva_merge_whatsapp_conversation_context(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.iva_merge_whatsapp_conversation_context(uuid, jsonb) to service_role;

