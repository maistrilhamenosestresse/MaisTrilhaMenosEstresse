# Manutenção

## Padrão de código

Comentários devem explicar motivos, riscos, invariantes e regras de negócio. Não comente uma atribuição óbvia nem replique o nome da função em português. Tipos e nomes claros são preferíveis a comentários longos.

## Antes de alterar

1. Leia o README da pasta e o documento de domínio.
2. Procure usos com `rg`.
3. Confirme se existe migration ou função SQL relacionada.
4. Preserve alterações locais que não pertencem à tarefa.
5. Faça a menor mudança coerente possível.

## Antes de concluir

- `npm run security:check`
- `npm run test`
- `npm run typecheck`
- `npm run lint`
- `npm run build`
- `npm audit`
- revisão do `git diff`

## Dependências

Dependências sem importação devem ser removidas. Atualizações de Next.js exigem leitura da documentação instalada em `node_modules/next/dist/docs`. Mudanças grandes devem ser feitas separadamente de alterações de negócio para facilitar reversão.

## Banco

Nunca edite uma migration aplicada. Crie uma migration nova, transacional quando possível, idempotente quando necessário e com permissões explícitas. Funções financeiras e administrativas devem ser executáveis somente pelos papéis previstos.
