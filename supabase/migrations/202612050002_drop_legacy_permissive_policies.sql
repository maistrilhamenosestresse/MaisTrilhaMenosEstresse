-- Remove políticas permissivas criadas pelos scripts SQL antigos da raiz do
-- repositório (security_setup.sql, whatsapp_messages.sql) que a migration
-- 202607160001 não removeu. Políticas do Postgres somam permissões (OR), então
-- uma política antiga aberta anula as políticas novas restritas.
-- Idempotente: pode rodar mesmo que os scripts antigos nunca tenham sido aplicados.

begin;

-- 1) whatsapp_messages: "Enable all access for all users" (USING true / WITH CHECK true)
--    permitia que qualquer visitante lesse e gravasse nomes, telefones e mensagens.
do $$
begin
  if to_regclass('public.whatsapp_messages') is not null then
    execute 'drop policy if exists "Enable all access for all users" on public.whatsapp_messages';
    execute 'alter table public.whatsapp_messages enable row level security';
    execute 'revoke all on table public.whatsapp_messages from anon, authenticated';
    execute 'drop policy if exists "whatsapp messages admin all" on public.whatsapp_messages';
    execute 'create policy "whatsapp messages admin all" on public.whatsapp_messages for all to authenticated using (public.is_admin()) with check (public.is_admin())';
  end if;
end
$$;

-- 2) Bucket fotos_agendas: qualquer usuário logado podia enviar, trocar ou apagar
--    fotos, e qualquer visitante podia ler mesmo com o bucket marcado como privado.
drop policy if exists "Upload Autenticado Fotos" on storage.objects;
drop policy if exists "Atualizacao Autenticada Fotos" on storage.objects;
drop policy if exists "Exclusao Autenticada Fotos" on storage.objects;
drop policy if exists "Leitura Publica Fotos" on storage.objects;
-- Nomes encontrados no banco de produção em 05/12/2026 (papel public = anon também):
drop policy if exists "Permitir upload publico" on storage.objects;
drop policy if exists "Permitir update publico" on storage.objects;
drop policy if exists "Permitir delete publico" on storage.objects;

drop policy if exists "fotos agendas admin all" on storage.objects;
create policy "fotos agendas admin all" on storage.objects
  for all to authenticated
  using (bucket_id = 'fotos_agendas' and public.is_admin())
  with check (bucket_id = 'fotos_agendas' and public.is_admin());

-- 3) Permissões de tabela sobrando para anon. O RLS já bloqueia linhas, mas
--    TRUNCATE ignora RLS e nenhuma rota pública precisa escrever nessas tabelas.
do $$
begin
  if to_regclass('public.historico_pontos') is not null then
    execute 'revoke insert, update, delete, truncate on table public.historico_pontos from anon';
  end if;
  if to_regclass('public.client_contracts') is not null then
    execute 'revoke truncate on table public.client_contracts from anon, authenticated';
  end if;
end
$$;

commit;
