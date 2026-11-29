# Supabase

`migrations` é o histórico imutável do banco. Os arquivos são aplicados em ordem pelo prefixo de data.

## Regras

- não alterar nem apagar uma migration já aplicada;
- criar uma nova migration para correções;
- preservar tabelas financeiras históricas;
- ativar RLS e declarar políticas;
- restringir funções privilegiadas ao `service_role`;
- tornar efeitos de webhook idempotentes;
- registrar alterações sensíveis em `audit_logs`.

A migration `202608220001_infinitepay_only_runtime.sql` encerra o uso ativo da Asaas sem apagar o histórico anterior.
