# Relatório de aceite final da IVa — 2026-10-15

## OPERACIONAL

- Site oficial, Supabase, AWS e endpoints InfinitePay passaram no `readiness:check` somente leitura.
- WA-AKG local está `CONNECTED`, com webhook ativo para a aplicação local e HMAC preservado.
- Conversa privada, agenda, seleção por ID, preços, vagas, descrição oficial, link de compra, perfil, XP, ranking, indicação e reservas próprias.
- Seis cenários comerciais básicos aprovados pelo proprietário no WhatsApp real e cobertos por regressão.
- Cadastro, contratos e seguro existem no fluxo real do site; a IVa consulta seus estados sem alterá-los.
- Pagamento só é concluído depois de consulta direta ao provedor e processamento backend idempotente.

## HOMOLOGADO EM AMBIENTE ISOLADO

- Fila/outbox, reconciliação, memória, funil, grants administrativos e merge concorrente de contexto.
- Cupom individual com campanha, agenda, cliente, validade, desconto backend e prevenção de reutilização.
- Estados de cadastro → documentos → carrinho → checkout pendente/erro/cancelamento → pago.
- Contrato do webhook financeiro: payload incompleto é recusado, estado pendente não vira venda, erro do provedor não vira sucesso, duplicata paga não reprocessa.
- Relatório administrativo: o evento `purchase.completed`, notificação e aviso são executados somente depois da função financeira idempotente confirmar processamento.

Essas evidências são testes/SQL/mocks contratuais. Não são pagamento sandbox externo nem entrega real de campanha.

## BLOQUEADO

- Aplicação de migrations sem reconciliar o histórico oficial do Supabase.
- Pagamento sandbox externo: não há `.env.homolog.local`, credenciais sandbox nem autorização para criar checkout.
- Campanhas privadas e disparos: flags devem permanecer desligadas; grupo comercial correto e ativação não foram aprovados.
- Descontos fora de cupom individual backend e qualquer parcelamento “sem juros”.
- Instagram/Postiz, publicação, ComfyUI/Wan, Chatterbox e troca de voz.
- Exclusão de figurinhas de terceiros: não suportada/comprovada pelo WA-AKG instalado.
- Publicação das quatro mídias pessoais bloqueadas: vídeo e fotos de `public/assets/FOTO-DA-EQUIPE` exigem consentimento/licença registrados. As outras 107 mídias não são vulnerabilidades automáticas, mas permanecem com pendências de licença/consentimento conforme o inventário.

## Evidências executadas

- Produção somente leitura: site, Supabase, AWS e InfinitePay aprovados.
- Runtime: tabelas das migrations IVa observadas, 2 identidades administrativas, 41 conversas, 138 contratos, 52 checkouts, 20 agendas, 177 reservas e 110 clientes. Contagens são diagnóstico, não alteração.
- Testes anteriores: 184 aprovados; teste real somente leitura da jornada: 1/1.
- Novo contrato de webhook financeiro: 3 testes aprovados; conjunto financeiro/jornada focal: 9/9.
- `security:check`: bloqueia corretamente 4 mídias pessoais e mantém 107 classificadas sem exclusão.

## Decisão de aceite

A IVa não está “100% concluída”. O núcleo de atendimento e consulta comercial pode operar na infraestrutura atual. Fila persistente ampliada, campanhas, sandbox financeiro e módulos externos exigem gates independentes. A ativação deve seguir `DEPLOYMENT_CHECKLIST_FINAL.md`; nenhuma flag, migration ou integração externa deve ser promovida em bloco.
