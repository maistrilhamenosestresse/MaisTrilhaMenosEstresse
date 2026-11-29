# Checklist de autorização da homologação IVa

Marque e autorize cada bloco separadamente. Preparar o bloco não autoriza sua execução.

## H0 — Segurança e dados

- [ ] Backup do banco de homologação criado e restauração testada.
- [ ] Projeto Supabase exclusivo de homologação confirmado.
- [ ] Nenhuma credencial coincide com produção.
- [ ] Inventário `MEDIA_INVENTORY.json` revisado; quatro mídias pessoais têm consentimento ou permanecem bloqueadas.
- [ ] Licença/proveniência dos 100 assets de jogo/editoriais registrada.
- [ ] Política de retenção, memória e exclusão aprovada.
- [ ] Autorizar aplicação das migrations somente em homologação.

## H1 — Banco, fila e MCPs

- [ ] Aplicar migrations `202610140004`–`202610140011` em ordem.
- [ ] Executar testes SQL e conferir privilégios/RLS.
- [ ] Configurar segredo de cifragem, cron e MCP exclusivos.
- [ ] Ativar fila em uma sessão privada de teste.
- [ ] Testar duplicata, timeout, reinício, `uncertain`, recibo e reconciliação.
- [ ] Autorizar memória para duas identidades fictícias.

## H2 — WhatsApp isolado

- [ ] Sessão WA-AKG exclusiva criada.
- [ ] Grupo sem clientes reais criado e JID registrado.
- [ ] Dois números de teste autorizados como administradores.
- [ ] Webhook HTTPS/assinatura configurado apenas para homologação.
- [ ] Autorizar envio de mensagens sintéticas ao grupo de teste.
- [ ] Validar espera de cinco minutos, prioridade humana, anti-spam e privacidade.
- [ ] Confirmar por evidência que figurinha de membro não pode ser apagada; manter política consultiva.

## H3 — Comercial e pagamento

- [ ] Agendas, vagas e clientes fictícios carregados no banco de teste.
- [ ] Provedor confirmou endpoint/conta sandbox; caso contrário, manter `PAYMENT_HOMOLOGATION_MODE=disabled`.
- [ ] Segredo do webhook sandbox configurado.
- [ ] Autorizar criação de checkout sandbox.
- [ ] Validar que somente webhook oficial muda pagamento/reserva.
- [ ] Testar duplicata, valor divergente, pós-venda, avaliação, pontos e indicação.

## H4 — Marketing, voz e mídia

- [ ] Conta Instagram profissional de teste e permissões de leitura aprovadas.
- [ ] Instância Postiz de teste disponível.
- [ ] Aprovação humana obrigatória confirmada; publicação continua indisponível.
- [ ] Kokoro e Chatterbox isolados; benchmark PT-BR aprovado por pessoas.
- [ ] ComfyUI/Wan 2.2 em worker separado; mídia sintética rotulada.
- [ ] Autorizar somente rascunhos e jobs sintéticos.

## H5 — Canário e rollback

- [ ] Painéis/alertas de fila, assinatura, latência, autorização e moderação ativos.
- [ ] Responsável e janela do ensaio definidos.
- [ ] Procedimento de desligar flags e workers testado.
- [ ] Estado do grupo antes do ensaio registrado.
- [ ] Critérios de interrupção aprovados.
- [ ] Autorização escrita para iniciar o canário recebida.

## Evidência obrigatória por jornada

Registrar data, ambiente, identidade fictícia, ID de evento, agente selecionado, tabelas consultadas, chave idempotente, ID da outbox, resultado do provedor e estado final. Resultado com mock deve ser rotulado `contract_simulation`; somente serviço externo de homologação autorizado recebe `external_homologation`.

