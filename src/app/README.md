# Aplicação Next.js

Esta pasta contém páginas, layouts e Route Handlers. Páginas públicas ficam diretamente sob `app`; o painel fica em `admin`; integrações HTTP ficam em `api`.

## Convenções

- Componentes interativos usam `"use client"`; segredos e integrações ficam no servidor.
- Mutações devem autenticar, autorizar, verificar origem, limitar o corpo e validar dados.
- APIs administrativas usam os helpers de `src/lib/server/auth.ts`.
- Respostas com dados privados usam `Cache-Control: private, no-store`.
- O checkout ativo é `/api/checkout` com InfinitePay.
- Páginas não devem chamar Supabase com `service_role` no navegador.

Consulte `docs/PROJECT_INDEX.md` para o mapa das jornadas e APIs.
