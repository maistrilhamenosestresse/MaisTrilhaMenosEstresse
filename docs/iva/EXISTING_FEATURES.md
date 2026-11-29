# IVa 3.0 — inventário e matriz de regressão (fase 0)

Auditoria local em 2026-10-14. Este documento descreve **código encontrado**, não certifica comportamento ponta a ponta em produção. Responsável técnico: equipe Mais Trilha/Codex; aprovação operacional: administradores do projeto. A árvore de trabalho já continha numerosas alterações e arquivos não rastreados; nada foi removido ou revertido.

| Funcionalidade atual | Código/rota | Estado e teste de regressão | Comportamento esperado / risco |
| --- | --- | --- | --- |
| Webhook WhatsApp e monitoramento de grupos | `src/app/api/webhooks/wa-akg/route.ts`, `src/lib/server/ai-operations.ts` | Parcial; assinatura HMAC e eventos no Supabase; falta teste integrado do webhook | Processar eventos sem duplicar efeitos; risco alto de replay e perda de eventos |
| Espera por resposta humana | `whatsapp-group-routing.ts`, `whatsapp-pending-questions.ts`, `scripts/run-iva-worker.mjs` | Implementado em fila SQL; `whatsapp-group-routing.test.ts`, `iva:check-db` | 300 s, cancelar ao responder; risco médio: worker/cron precisa estar ativo |
| Figurinhas da IVa | `whatsapp-stickers.ts`, catálogo v1, `src/lib/whatsapp.ts` | Implementação parcial; `whatsapp-stickers.test.ts` | Envio com cooldown; risco de URL inacessível ao WA-AKG |
| Bloqueio de figurinhas de membros | webhook + WA-AKG local | **Não implementado**. WA-AKG expõe evento `STICKER`; rota DELETE inspecionada só apaga mensagens `fromMe: true` | Não prometer remoção de sticker de outro membro. Política de aviso/registro exige nova implementação e testes; risco alto |
| Moderação textual e visual | `whatsapp-moderation.ts`, `moderation-lexicon.ts`, `whatsapp-vision.ts` | Parcial; testes de texto/visão | Revisão contextual e aviso privado; risco alto de falso positivo, indisponibilidade NIM e bloqueio coletivo |
| Bloqueio/reabertura do grupo | webhook, `src/lib/whatsapp.ts` | Parcial; não há teste real de permissão administrativa do bot | Confirmar estado no WA-AKG, auditar decisão, não bloquear por exemplo sintético isolado; risco alto |
| Identidade e comandos admin | `iva/admin-identity.ts`, `whatsapp-bot.ts`, webhook | Parcial; DB JID/LID/telefone e senha temporária; falta teste de autorização ponta a ponta | Consultas sensíveis só no privado; risco alto de fallback de telefone ambíguo e papel excessivo |
| Conversas, avaliações e relatórios | `whatsapp-conversations.ts`, `ai-operations.ts`, crons | Parcial; mensagens criptografadas em armazenamento, relatórios PDF | Retenção e envio dependem de cron, chave criptográfica e gateway; risco médio/alto |
| Áudio e voz | `voice.ts`, `whatsapp-vision.ts`, webhook | Parcial; `voice.test.ts`, `whatsapp-vision.test.ts` | Transcrever áudio; Kokoro/texto como fallback; vídeo por quadros se FFmpeg habilitado; risco de latência |
| Menus interativos | `src/lib/whatsapp.ts`, WA-AKG | Parcial, fallback textual | Botão nativo depende de cliente/sessão QR; não garantir renderização; risco médio |
| Perfil, agenda, reservas e listas | `whatsapp-bot.ts`, `iva/tools/agendas.ts` | Parcial; consultas dinâmicas e busca por edição; falta teste com banco fictício | Não divulgar CPF/telefone em grupo; risco alto de edição errada e dados sensíveis |
| XP, ranking e indicação | `loyalty.ts`, `whatsapp-bot.ts`, migração `202610090001` | Parcial; `loyalty.test.ts` caracteriza assinatura RPC, chave diária | Apenas identidade vinculada; evento idempotente; risco alto se RPC mudar |
| Compra e pagamento | `src/app/api/checkout/route.ts`, webhook InfinitePay, `provider-payment-processing.ts` | Implementado no site; sem prova de compra integral pelo bot | Pagamento somente confirmado pelo backend/provedor; risco alto |
| Cron, reconexão, backup e deploy | `vercel.json`, scripts, `.tmp/wa-akg`, docs | Parcial; reconexão depende do processo WA-AKG | Manter worker/WA-AKG/backup e observar falhas; risco alto |
| MCP, memória individual, supervisor, Instagram e vídeo criativo | Sem runtime integrado identificado | **Não iniciado** | Implementar por flags desligadas, sem publicação/mensagens automáticas |

## Baseline antes de alterações de fase 1

- `npm.cmd test`: 12 arquivos, 60 testes, passou.
- `npm.cmd run typecheck`: passou.
- `npm.cmd run iva:v2:validate`: passou; 64 mil diálogos e 80 mil enunciados **sintéticos**, não dados reais independentes.
- `npm.cmd run security:check`: falhou porque há 111 mídias binárias em `src/` ou `public/` no workspace existente. Não foram removidas.
- `npm.cmd run lint`: passou após a primeira rodada de alterações; reexecutar no gate final.
- Novo teste `loyalty.test.ts` falhou primeiro: a chamada RPC usava nomes de parâmetros inexistentes na migração. Corrigido no mesmo fluxo, teste passou. Não implica que a função no banco remoto tenha sido verificada.

## Conflitos e decisões pendentes

1. O prompt atual exige transparência de que IVa é IA; `whatsapp-ai.ts` ordena explicitamente que ela nunca diga isso, seguindo pedido anterior. Não mudar personalidade sem aprovar texto público e testar UX.
2. O bloqueio automático configurável atual aceita gravidade 3. O novo prompt pede limiar conservador e contexto adicional. Antes de mudar uma regra ativa, definir política por grupo e validar exemplos reais.
3. O WA-AKG QR não é a API oficial da Meta. A rota DELETE inspecionada pressupõe `fromMe: true`; portanto remoção de sticker de participante **não está comprovada**.
4. Não há consentimentos Meta/Instagram, GPU/hosting de vídeo, licenças de modelos nem aprovação de publicação registrados nesta auditoria. Recursos externos permanecem desligados.

## Gate G0

Inventário concluído; cobertura mínima **não** concluída para webhook, bloqueio de grupo e stickers de membros. Não ativar fase nova ou deploy nesses fluxos sem fixtures assinadas, testes de identidade e ensaio controlado no WA-AKG.
