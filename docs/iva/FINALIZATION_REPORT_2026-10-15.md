# Finalização operacional local da IVa — 2026-10-15

## Resultado comprovado

- Runtime local: site na porta 3100 e WA-AKG na porta 3001.
- Sessão WA-AKG existente: `CONNECTED`; webhook ativo para `http://127.0.0.1:3100/api/webhooks/wa-akg`.
- Proteção do webhook preservada: requisição sem assinatura retorna HTTP 401.
- Esquema consultado pelo verificador: fila, outbox, memória, funil, políticas, agentes administrativos, agendas, reservas e clientes disponíveis.
- Jornada real somente leitura: lista de cachoeiras, seleção da Cachoeira do Tombador pelo `agenda_id`, R$ 290,00 para duas pessoas, R$ 435,00 para três pessoas e link `/agenda/{id}`. Não houve envio de WhatsApp, lead, reserva, cupom ou pagamento.
- Continuidade adicional: quantidade por extenso, “somos três”, acompanhante e pedido de link usam a trilha ativa.
- Segurança factual: perguntas de agenda/preço/vagas/localização/distância/checkout não chegam ao modelo generativo quando a fonte oficial falha.
- Observabilidade: logs estruturados usam um identificador de correlação derivado por hash e não incluem mensagem, telefone, JID, token ou segredo.

## Validação

- Testes automatizados: 51 arquivos e 181 testes aprovados antes do teste de aceitação.
- Aceitação real somente leitura: 1/1 aprovada, executada separadamente com `RUN_IVA_REAL_READONLY_ACCEPTANCE=true`.
- ESLint: aprovado.
- TypeScript: aprovado.
- Build Next.js 16.3.2: aprovado.
- PostgreSQL isolado: merge atômico do contexto já comprovado anteriormente em dois processos; migrations de homologação não foram aplicadas remotamente.

## Limites e bloqueios mantidos

- Nenhum deploy, migration remota, campanha, mensagem sintética, reserva ou pagamento foi executado.
- A entrega externa do WhatsApp não foi validada nesta rodada porque não houve autorização para envio real.
- `security:check` permanece corretamente vermelho: 4 mídias identificáveis estão bloqueadas para revisão de privacidade; 107 outras mídias são assets ou pendências de licença/consentimento. Nada foi excluído.
- A instalação WA-AKG comprova exclusão apenas de mensagens próprias (`fromMe: true`); não há evidência de remoção de figurinha enviada por membro.
- Parcelamento em 6x sem juros, campanhas privadas, Instagram, publicação e geração audiovisual continuam bloqueados/desligados até homologação e autorização próprias.

## Próximo teste autorizado

Usar um contato e grupo de ensaio explícitos. Enviar, nessa ordem: pedido de cachoeira para duas pessoas; escolha do Tombador; preço; alteração para três; pedido de compra; interrupção/reinício entre mensagens. Conferir correlação no log, uma resposta por entrada, contexto persistido e ausência de fatos não cadastrados. Ações administrativas, campanhas e pagamentos devem permanecer fora desse ensaio.
