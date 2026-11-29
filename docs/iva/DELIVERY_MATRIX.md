# Entrega de mensagens da IVa — 2026-10-14

Estado local, não ativado em produção. `IVA_PERSISTENT_QUEUE_ENABLED=false` permanece o padrão.

| Origem | Mídia/efeito | Rota atual com flag ativa | Observação |
| --- | --- | --- | --- |
| Webhook WA-AKG: resposta privada/grupo sem menu/áudio | texto | `iva_outbox` → cron IVa | chave derivada do ID recebido; registra ID do WA-AKG quando fornecido |
| Diálogo de memória | texto | `iva_outbox` → cron IVa | identidade e consentimento verificados antes do enfileiramento |
| Encerramento por inatividade | texto | `iva_outbox` → cron IVa | chave estável por conversa |
| Webhook: menus, áudio, autenticação admin, aviso/alerta de moderação, confirmação de grupo, relatórios | texto/menu/áudio | direto | faltam chaves idempotentes por efeito e política de latência; não migrar cegamente |
| Perguntas pendentes de grupo | texto/figurinha | direto | estado da pergunta e envio ainda não transacionais |
| Relatório diário | PDF | direto | geração e envio exigem armazenamento de artefato/versão |
| Aniversário, compra, teste admin | texto/imagem | direto | são outros produtores; exigem chave por evento e controle de consentimento |
| Figurinhas | sticker | direto | não confundir envio com capacidade de apagar sticker de terceiros |

Migração adicional desta continuação: falha de transcrição, aviso de comando administrativo no grupo e pedido de autenticação do plantão passam pela função comum com chave estável quando executados pelo worker. Ações que alteram grupo, alertas urgentes, menu, áudio, figurinha, PDF e notificações de compra/aniversário continuam diretas até terem contrato idempotente específico.

O WA-AKG instalado retorna `data.key.id` após `ChatService.sendTextMessage`, emite `message.sent` com `key.id` e `message.status` com `keyId` e estados `SENT`, `DELIVERED`, `READ`. A implementação local captura o ID no aceite e reconcilia `DELIVERED`/`READ` por esse ID no webhook HMAC assinado. Isso demonstra aceitação pelo serviço, não entrega ao aparelho. Não foi encontrado no endpoint de envio um parâmetro de chave idempotente do cliente; não assumir deduplicação do provedor.

Falha antes de chamar o provedor: item segue pendente/rejeitado e pode ter nova tentativa. HTTP 4xx conhecido: rejeitado com backoff. HTTP 5xx, timeout ou exceção de rede: estado **incerto** e nenhum reenvio automático. Queda do worker durante `sending`: lease expirado vai para **incerto**. Queda após aceite antes de persistir `provider_message_id`: não há ID para reconciliar automaticamente; exige revisão por operador. Uma confirmação posterior identificada pode elevar `accepted` a `delivered` ou `read`, mas não resolve esse último intervalo. Portanto não há garantia de entrega exatamente uma vez, nem de chegada/leitura quando não há recibo.

Critérios restantes para ativação: migrar os demais envios elegíveis com chaves por efeito; UI autenticada para itens incertos; correlação de recibos em grupo de ensaio WA-AKG; testes integrados de falhas e duplicação com Supabase local completo; revisão das 111 mídias e do gate G0. O ensaio SQL usa PostgreSQL isolado com papéis Supabase simulados, não é teste de serviço Supabase completo.
