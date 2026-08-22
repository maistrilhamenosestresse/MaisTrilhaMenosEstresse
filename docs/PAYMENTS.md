# Pagamentos InfinitePay

## Provedor ativo

Pix e cartão usam exclusivamente a InfinitePay. A identificação da loja vem de `INFINITEPAY_HANDLE`; URLs e credenciais ficam no ambiente do servidor.

## Princípios

- o preço final é calculado no servidor;
- o navegador não escolhe o status de uma cobrança;
- o webhook não é aceito como confirmação suficiente;
- a transação é consultada novamente na InfinitePay;
- efeitos financeiros são idempotentes;
- lotes de reserva ficam vinculados ao proprietário do checkout;
- pontos e benefícios são revertidos quando o estado financeiro exige.

## Arquivos

- `src/app/api/checkout/route.ts`: inicia a compra de trilhas.
- `src/lib/server/infinitepay-checkout.ts`: cria o checkout.
- `src/app/api/webhooks/infinitepay/route.ts`: recebe eventos.
- `src/app/api/checkout-infinitepay/status/route.ts`: consulta o retorno.
- `src/lib/server/infinitepay-payment-processing.ts`: valida dados InfinitePay.
- `src/lib/server/provider-payment-processing.ts`: aplica os efeitos no banco.

## Histórico Asaas

As tabelas `asaas_payments` e `asaas_webhook_events`, além das migrations antigas, existem somente para auditoria e backup. Não há rota ativa, cron, cliente HTTP ou opção de checkout Asaas.
