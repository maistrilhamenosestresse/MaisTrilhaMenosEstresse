# Utilitários de infraestrutura

`supabase/client.ts` cria o cliente público do navegador. `supabase/server.ts` cria o cliente baseado em cookies para Server Components e Route Handlers. `supabase/middleware.ts` mantém a sessão durante a passagem pelo proxy.

Somente a chave publicável pode chegar ao navegador. O `service_role` é criado exclusivamente por `src/lib/server/supabase-admin.ts`.
