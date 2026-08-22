# Deploy e operação

## Ordem recomendada

1. Configure as variáveis descritas em `.env.example` no ambiente de destino.
2. Confirme buckets AWS separados para mídia e backup.
3. Execute as migrations na ordem dos nomes dos arquivos. O script local exige o caminho explícito: `npm run db:migrate -- supabase/migrations/ARQUIVO.sql`.
4. Rode `npm ci` e `npm run verify`.
5. Rode `npm run readiness:check` com acesso aos serviços do ambiente.
6. Publique a versão e teste cadastro, checkout, webhook, contratos, álbum e painel.
7. Execute e verifique um backup manual.

## Rotinas Vercel

- backup diário às 03:30;
- verificação semanal do backup;
- mensagem de aniversário diária.

Todas as rotas de cron exigem `Authorization: Bearer <CRON_SECRET>`.

## Pós-deploy

- confira erros 4xx/5xx e duração das funções;
- confirme uma transação de baixo valor em ambiente controlado;
- valide que o webhook InfinitePay foi reconfirmado;
- teste usuário comum contra rotas administrativas;
- confirme expiração de links e URLs assinadas;
- confira o layout em Android, iPhone e desktop.

## Reversão

Reverta o código pelo Git, mas não reverta migrations destrutivamente. Mudanças de banco devem receber uma nova migration corretiva. Preserve registros financeiros e de auditoria.
