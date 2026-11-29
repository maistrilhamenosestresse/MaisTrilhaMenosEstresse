# Homologação final da jornada comercial — 2026-10-15

## Matriz de evidências

| Funcionalidade | Resultado | Tipo de evidência |
| --- | --- | --- |
| Consultar trilhas e escolher Tombador | Aprovado no WhatsApp pelo proprietário; regressão automatizada preservada | Execução real + teste |
| R$ 290 para duas pessoas | Aprovado | Execução real + agenda real somente leitura + teste |
| R$ 435 para três pessoas | Aprovado | Execução real + agenda real somente leitura + teste |
| Link `/agenda/{agenda_id}` | Aprovado | Execução real + agenda real somente leitura + teste |
| Transporte pela descrição oficial | Aprovado; resposta específica não repete preço/vagas | Execução real anterior + regressão |
| Respostas naturais | Preço, detalhes, compra, erro e cancelamento têm respostas distintas e próxima ação curta | Teste automatizado |
| Cadastro e dados do seguro | Rotas e campos reais confirmados; acompanhamento consulta `clients` | Inspeção de código + simulação contratual |
| Termo e seguro | Assinaturas reais em `client_contracts`, tipos `responsibility` e `insurance` | Inspeção de schema + simulação contratual |
| Carrinho e checkout | Link oficial preservado; erro e retomada mantêm `agenda_id` e quantidade | Teste automatizado |
| Cupom individual de 10% | Vínculo campanha/agenda/cliente, validade, isolamento e uso único aprovados | PostgreSQL isolado; transação com `ROLLBACK` |
| Pagamento pendente | Não conclui venda por mensagem do cliente | Teste automatizado |
| Pagamento confirmado | Somente estado `paid`/reserva `pago`, alimentado pelo processador oficial | Simulação de contrato; sem pagamento externo |
| Relatório administrativo | `purchase.completed` e aviso administrativo nascem depois de `finalize_*` retornar sucesso | Inspeção de código + testes de processador |
| Duplicidade financeira | Checkout já pago não chama novamente provedor/processador | Teste automatizado |
| Cancelamento/erro/retomada | Estados separados, sem alegar cobrança ou cancelamento financeiro inexistente | Teste automatizado |

## Mudanças desta etapa

- Respostas de preço não repetem vagas ou descrição.
- Respostas de detalhes oficiais não repetem preço ou vagas.
- Compra e retomada conservam trilha e quantidade e entregam diretamente o próximo passo.
- Cancelar a conversa comercial não afirma cancelamento de uma reserva/pagamento que não foi confirmado.
- “Já paguei” consulta cadastro, contratos, reserva e o checkout associado àquela reserva; não confia no texto.
- A consulta financeira correlaciona o checkout pelo `order_nsu` ou lote da reserva selecionada, evitando usar uma compra diferente do mesmo cliente.

## Validação executada

- Suíte: 52 arquivos aprovados, 1 suíte opt-in ignorada; 184 testes aprovados, 1 teste opt-in ignorado.
- Aceitação opt-in com agenda real, somente leitura: 1/1 aprovada.
- Cupom/desconto: SQL no PostgreSQL isolado aprovado, terminado em `ROLLBACK`.
- Lint, typecheck e build Next.js 16.3.2: aprovados.
- Site recarregado na porta 3100; WA-AKG preservado na porta 3001; webhook sem assinatura retorna 401.

## Bloqueios

- Não houve checkout nem pagamento externo de sandbox: faltam credenciais/ambiente financeiro de homologação e autorização específica para criar a transação.
- Não houve cadastro de uma pessoa real de teste nem assinatura real nesta rodada; foram validados código, schema e estados simulados.
- Nenhum disparo comercial, cobrança, deploy ou migration remota foi executado.
- Parcelamento sem juros continua bloqueado até confirmação contratual e técnica do provedor.

## Primeiro ensaio externo permitido

Requer cliente de teste explicitamente identificado, conta Supabase de homologação, URL/credenciais sandbox do provedor, agenda fictícia e autorização separada para criar checkout. O ensaio deve usar valor controlado do sandbox, confirmar o retorno pelo webhook oficial, conferir `purchase.completed` uma única vez e testar estorno/cancelamento conforme a capacidade documentada do provedor.
