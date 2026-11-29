-- Localiza cadastros pelo telefone ignorando +55, espaços, parênteses e hífens.
create or replace function public.find_client_by_phone_suffix(p_phone text)
returns table (id uuid, full_name text, phone text)
language sql
security definer
set search_path = public
as $$
  select c.id, c.full_name, c.phone
  from public.clients c
  where right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 11)
      = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 11)
  limit 2;
$$;

revoke all on function public.find_client_by_phone_suffix(text) from public, anon, authenticated;
