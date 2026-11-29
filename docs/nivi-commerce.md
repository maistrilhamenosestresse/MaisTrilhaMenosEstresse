# Nivi Commerce - canal WhatsApp oficial (homologacao)

O checkout InfinitePay continua exclusivamente no site. O WA-AKG permanece em funcionamento; nao migrar a sessao atual sem verificar coexistencia oficial com a Meta.

## Entregue nesta etapa
- Contrato de mensagens Cloud API BR: order_details/review_and_pay, pix_dynamic_code e order_status/review_order.
- Cliente Graph API server-only, desativado por padrao, com timeout e recibo de envio.
- Validador de assinatura HMAC da Meta e conciliacao estrita por referencia, BRL, valor em centavos, transacao e status.
- Testes de contrato sem enviar mensagens nem criar cobrancas.

## Configuracao (somente ambiente de teste)
NIVI_COMMERCE_ENABLED=false
NIVI_META_GRAPH_VERSION=<versao suportada no painel Meta>
NIVI_META_PHONE_NUMBER_ID=<ID do telefone oficial>
NIVI_META_ACCESS_TOKEN=<token de acesso do servidor>
NIVI_META_APP_SECRET=<segredo do aplicativo>
NIVI_META_VERIFY_TOKEN=<segredo independente para verificacao do webhook>

Nao preencher segredos em codigo, logs ou chat. A flag so deve ser habilitada depois da integracao completa.

## Dependencias e proximas etapas
1. Vincular uma WABA brasileira e numero Cloud API autorizado. Verificar coexistencia/migracao e janela de atendimento de 24h. Aprovar templates de pagamento/status fora da janela. A configuracao oficial depende da conta Meta.
2. Selecionar PSP Pix (nao InfinitePay). Asaas existe como configuracao legada local, mas conta, disponibilidade e autorizacao nao foram confirmadas. Meta nao gera nem concilia Pix por conta propria. Implementar cobranca dinamica com expiracao, referencia unica e consulta autenticada; nao aceitar comprovantes nem texto como pagamento.
3. Implementar webhook Meta autenticado com fila duravel/idempotente separada do WA-AKG; nao entregar eventos da Cloud API para o worker legado sem roteamento de transporte.
4. Reutilizar agenda e create_pending_reservation_batch com identificacao comprovada do cliente. Preservar validacao de cadastro, CPF, RG, contato de emergencia, assinatura e contratos. Nao criar conta ou vincular cadastro apenas pelo telefone. Nao pedir senha, cartao ou documentos sensiveis por mensagem comum; avaliar WhatsApp Flows e fluxo seguro de assinatura. Registrar canal comercial separado, bloquear concorrencia entre InfinitePay e Pix e reconciliar expiracao das vagas antes de cobrar.
5. Persistir pedido, valor, expiracao, referencia, recibos e idempotencia em migracao aditiva revisada. Backup antes de qualquer alteracao no Supabase compartilhado.
6. Integrar consulta do PSP, finalizacao atomica de reserva, financeiro e notificacao nativa. Garantir que callback duplicado nao confirme duas vezes; pagamento tardio ou valor divergente vai para conciliacao manual. Usar template aprovado se janela encerrada.
7. Homologar com numero Meta de teste, PSP sandbox e cliente ficticio autorizado; nenhuma cobranca real antes da aprovacao.

Referencias:
- https://developers.facebook.com/docs/whatsapp/cloud-api/payments-api/payments-br
- https://docs.360dialog.com/docs/messaging/payments/payments-api-brazil-only/how-to-use-payments-api
- https://developers.cm.com/messaging/docs/payments-brazil
