# Plano de ativação gradual da IVa

Checklist consolidado para entrega: `DEPLOYMENT_CHECKLIST_FINAL.md`. Auditoria atual de migrations: `MIGRATION_AUDIT_2026-10-15.md`. Relatório de aceite: `FINAL_ACCEPTANCE_REPORT_2026-10-15.md`.

Estado em 14/10/2026: ativação local controlada no servidor existente. Memória, supervisor privado, agentes comerciais, MCPs, revisão de outbox e política consultiva de figurinhas estão ligados em `.env.local`. A fila persistente foi mantida desligada porque a RPC remota `iva_claim_job(p_lease_seconds)` não está disponível (`PGRST202`). Nenhuma migration foi aplicada e nenhuma flag nova foi ativada em deploy/Vercel.

Rollback local preparado em `.tmp/iva-rollback/2026-10-14T17-46-05-033Z`; `node scripts/rollback-iva-local.mjs` restaura a configuração anterior. Depois é necessário reiniciar apenas Next e o worker, nunca o WA-AKG.

O checklist operacional que exige autorização por bloco está em `HOMOLOGATION_CHECKLIST.md`. A configuração-base está em `.env.homolog.example`; valide uma cópia privada com `npm run iva:homolog:check -- .env.homolog.local`. O verificador não abre conexões e rejeita endpoint de produção, entrega real ou feature experimental previamente ligada.

## 1. Ordem segura das migrations

1. Fazer backup verificável e registrar a versão atual do esquema.
2. Aplicar, em homologação, `202610140004_iva_group_sticker_policy.sql` até `202610140011_iva_media_jobs.sql`, na ordem numérica.
3. Após cada migration, executar os testes SQL correspondentes e validar privilégios de `anon` e `authenticated`.
4. Ativar primeiro fila/outbox sem agentes; depois memória; depois comercial; por último marketing/mídia/voz.
5. Produção exige uma autorização separada. Não executar migrations por esta documentação.

As migrations são aditivas. Rollback de emergência é por flags e interrupção dos workers; remoção de tabelas exige nova migration revisada e backup, nunca comando destrutivo improvisado.

## 2. Variáveis e flags

Começar todas desligadas: `IVA_PERSISTENT_QUEUE_ENABLED`, `IVA_OUTBOX_REVIEW_ENABLED`, `IVA_MEMORY_ENABLED`, `IVA_MEMORY_MCP_ENABLED`, `IVA_PRIVATE_SUPERVISOR_ENABLED`, `IVA_COMMERCIAL_AGENTS_ENABLED`, `IVA_COMMERCIAL_MCP_ENABLED`, `IVA_INSTAGRAM_READ_ENABLED`, `IVA_POSTIZ_READ_ENABLED`, `IVA_EDITORIAL_DRAFTS_ENABLED`, `IVA_MEDIA_PIPELINE_ENABLED`, `IVA_COMFYUI_ENABLED` e `IVA_CHATTERBOX_ENABLED`.

Segredos necessários conforme o módulo: `WA_WEBHOOK_SECRET`, `CRON_SECRET`, chave de cifragem do assistente, credenciais Supabase de backend, token Graph do Instagram, `POSTIZ_API_KEY`, credencial do ComfyUI e credencial do wrapper Chatterbox. Nunca usar variáveis públicas (`NEXT_PUBLIC_*`) para segredos.

## 3. Credenciais e infraestrutura pendentes

- Supabase de homologação isolado, com backup/restore ensaiado.
- Sessão WA-AKG e grupo exclusivamente de teste, com administradores autorizados.
- Conta profissional Instagram e permissões oficiais aprovadas.
- Instância Postiz de teste.
- Serviços separados ComfyUI/Wan 2.2 e Chatterbox PT-BR; capacidade de GPU a dimensionar por benchmark.
- Kokoro funcional para fallback.

## 4. Gates de aprovação

| Etapa | Critério mínimo | Ativação inicial |
| --- | --- | --- |
| Fila/outbox | replay, duplicata, timeout, restart, recibo e reconciliação aprovados | 1 sessão privada de teste |
| Memória | consentimento, correção, exclusão e isolamento aprovados | 2 identidades de teste |
| Comercial | agenda/preço/vaga reais e pagamento apenas por webhook oficial | equipe interna |
| Grupo | admin, cinco minutos, anti-spam, privacidade e moderação revisados | 1 grupo autorizado |
| Marketing | somente leitura e rascunho; aprovação humana comprovada | homologação |
| Voz/mídia | Opus válido, fallback e jobs pesados isolados | mensagens sintéticas de teste |

## 5. Sequência de canário

1. Fila/outbox em conversa privada interna, observando 24 horas.
2. Memória para duas contas de teste com consentimento explícito e exercício de exclusão.
3. Consulta comercial sem checkout; depois link oficial; pagamento apenas no sandbox/provedor homologado.
4. Grupo autorizado com a IVa sem poder de fechar/abrir; depois habilitar ações administrativas uma a uma.
5. Marketing somente leitura e rascunhos. Publicação permanece fora de escopo até nova autorização.

## 6. Rollback

- Desligar a flag do módulo e parar apenas seu worker.
- Manter outbox `uncertain` para revisão; não reenviar automaticamente.
- Preservar auditoria e dados cifrados para investigação conforme política de retenção.
- Reverter voz para Kokoro desligando `IVA_CHATTERBOX_ENABLED`.
- Parar worker audiovisual sem misturá-lo à fila do WhatsApp.
- Se a falha envolver privacidade ou autorização, suspender imediatamente o módulo e abrir incidente.

## 7. Observabilidade e alertas

Alertar por: crescimento de `uncertain/dead`, lease expirado, replay anormal, falha de assinatura, latência do webhook, erros do provedor, falha de descriptografia, tentativa de acesso cruzado, moderação crítica e divergência entre pagamento e reserva. Painéis devem mascarar JIDs e nunca registrar tokens, mensagens privadas em claro ou mídia sensível.

## 8. Riscos conhecidos

- WA-AKG não comprova entrega exatamente uma vez; timeout após aceite permanece `uncertain`.
- A instalação atual não demonstra exclusão de figurinha enviada por membro.
- Serviços de IA, voz e vídeo podem ficar indisponíveis, variar em qualidade ou exigir GPU.
- Métricas de Instagram não equivalem a conversão comercial.
- Ações de moderação automática podem errar contexto; casos críticos exigem auditoria e procedimento humano.

## 9. Segurança e privacidade

- Identidade vem do transporte verificado, nunca de argumento do modelo.
- Memória é opt-in, cifrada, corrigível e excluível; memória privada nunca entra em resposta de grupo.
- Service role fica somente no backend.
- Pagamento é confirmado exclusivamente por evento oficial validado.
- Aprovação editorial deve ser independente; conteúdo artificial precisa de rótulo.
- Rever retenção, base legal, consentimento de mídias e acesso dos administradores antes do canário.

## 10. Ensaio em grupo WhatsApp autorizado

Criar grupo sem clientes reais; registrar nome/JID e dois administradores de teste; usar dados e mídia sintéticos; validar saudação sem spam, chamada por nome, espera de cinco minutos, resposta humana prioritária, pergunta pendente, ofensa ambígua e grave, foto/áudio, figurinha, fechamento/reabertura permitido e recibos. Registrar horários, IDs do provedor e estado da outbox. Encerrar restaurando permissões do grupo e desligando todas as flags. Qualquer mensagem a pessoas reais ou alteração de grupo exige autorização operacional explícita.

