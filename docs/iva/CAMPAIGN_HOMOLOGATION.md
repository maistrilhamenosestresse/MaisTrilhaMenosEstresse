# Homologação de campanhas privadas

## Ordem local

1. Restaurar um backup anonimizado em um Supabase separado.
2. Aplicar as migrations existentes até `202610140011`.
3. Aplicar `202610140012_iva_private_sales_campaigns.sql`.
4. Aplicar `202610140013_iva_admin_grants_persistent.sql`.
5. Aplicar `202610140014_iva_campaign_coupons.sql`.
6. Aplicar `202610140015_iva_commercial_group_selection.sql`.
7. Executar testes de consentimento, autorização, cupom e checkout somente com clientes fictícios.

Dependências: `clients`, `agendas`, `whatsapp_client_identities`, `iva_admin_identities`, `hidden_trail_campaigns` e `hidden_trail_claims`. As tabelas novas têm RLS habilitada, não concedem acesso a `anon`/`authenticated` e as funções mutáveis são restritas a `service_role`.

## Integridade

- audiência única por campanha e JID;
- consentimento promocional separado e revogável por cliente;
- grant administrativo com hash, expiração, uso único e consumo transacional;
- sessão administrativa compartilhada, curta e com permissões explícitas;
- cupom individual único por campanha/cliente, vinculado à agenda, com validade;
- checkout valida cliente, agenda, expiração e reutilização no backend;
- campanha precisa estar `approved` para emitir cupom;
- nenhum worker de disparo é ativado por essas migrations.

## Rollback

Executar os arquivos em `supabase/migrations/rollback` na ordem inversa: `015`, `014`, `013`, `012`. Antes, confirmar que não há checkout em andamento nem cupom reservado. O rollback de `014` remove apenas extensões de campanha; preserva as tabelas históricas de cupons ocultos.

## Critério para ativação

Não ativar disparos enquanto não houver: grupo correto na sessão WA-AKG, consentimentos fictícios válidos, grant persistente validado entre dois processos, cupom resgatado uma única vez, pagamento sandbox confirmado por webhook, opt-out comprovado e aprovação humana registrada.
