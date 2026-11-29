# Homologação da IVa vendedora — 2026-10-14

Nenhum disparo, cobrança, deploy ou migration remota foi executado.

## Matriz de evidências

| Área | Estado | Evidência | Pendência |
| --- | --- | --- | --- |
| Sessão WA-AKG | Execução real, somente leitura | Sessão `CONNECTED`, perfil `MaisTrilha`, número mascarado terminado em 3094 | O grupo comercial correto precisa ingressar/sincronizar na sessão |
| Grupos disponíveis | Execução real, somente leitura | `Controle de gastos` (2) e `OS VIDAS RESUMIDAS EM ÁLCOOL` (5) | Não usar nenhum deles como substituto |
| Seleção por JID | Implementada e testada localmente | Rota administrativa valida o JID na sessão antes do `upsert`; migration 015 e rollback aprovados no PostgreSQL isolado | Aplicar 015 somente na homologação autorizada e selecionar o JID correto |
| Consentimento | Simulação com banco real isolado | Cliente fictício consentido foi elegível; cliente sem consentimento foi excluído | Auditar/importar consentimentos reais, versões e revogações no ambiente de homologação |
| Campanha de 10% | Simulação com banco real isolado | Campanha aprovada fictícia vinculada a agenda fictícia | Aprovação humana e dados de homologação |
| Cupom individual | Execução SQL local isolada | Vínculo campanha/agenda/cliente, validade, desconto no backend, bloqueio de cliente divergente e de reutilização | Exercitar pela API de checkout no sandbox |
| Jornada comercial | Simulação determinística | Plano `dry_run`, allowlist explícita, personalização e exclusão sem consentimento | Cadastro/contrato/seguro dependem do fluxo externo de homologação |
| Pagamento | Não executado | Código só confirma por evento financeiro confiável | Credenciais e webhook sandbox InfinitePay |
| 6x sem juros | Bloqueado corretamente | Integração atual não envia condição de assunção de taxas nem plano de parcelas | Definir no produto InfinitePay, confirmar API/contrato e responsável pelas taxas |
| Autorização administrativa | Execução SQL local isolada | Dois processos `psql`: identidade errada, replay e expirado negados; correto aceito uma vez; sessão compartilhada com permissões | Homologar painel → token → WhatsApp com duas identidades reais de teste |
| Envio real controlado | Implementado, desativado | `dry_run`, allowlist, teto de 1–10 contatos, confirmação obrigatória | Não há worker de disparo habilitado; requer autorização separada |
| Cancelamento/revogação | Implementado e testado por unidade/SQL | Estados de campanha e revogação separados | Validar ponta a ponta no sandbox |

## Primeiro teste real autorizado

1. Fazer o número terminado em 3094 participar do grupo oficial e confirmar que o WA-AKG o lista.
2. Aplicar 012–015 em um Supabase de homologação após backup e ensaio de rollback.
3. Criar duas identidades fictícias, consentimentos específicos e uma agenda sandbox.
4. Configurar `IVA_CAMPAIGN_MODE=dry_run`, allowlist com os JIDs de teste e máximo de 2 destinatários.
5. Autorizar um administrador pelo painel e consumir o token de uso único no privado.
6. Revisar audiência, mensagens e cupom antes de autorizar qualquer envio.
7. Executar no máximo uma mensagem por destinatário de teste e observar outbox/recibos.
8. Finalizar compra exclusivamente no sandbox e aceitar pagamento apenas pelo webhook validado.

## Garantias que não são declaradas

- A lista do WA-AKG não prova que um grupo ausente exista ou esteja sincronizado.
- Um aceite HTTP do WA-AKG não prova entrega exatamente uma vez.
- Testes SQL e mocks não equivalem a uma compra InfinitePay real.
- A condição de seis parcelas sem juros não está disponível na integração atual.
