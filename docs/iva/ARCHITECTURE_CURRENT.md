# Arquitetura atual da IVa — fase 0

`WA-AKG` recebe eventos da sessão QR e envia webhook assinado a `src/app/api/webhooks/wa-akg/route.ts`. A rota resolve remetente/grupo, transcreve áudio, registra eventos/conversas, consulta identidade admin, modera texto e mídia, decide entre resposta imediata e pergunta pendente e envia texto/áudio/menu/figurinha pelo `src/lib/whatsapp.ts`.

`iva_pending_questions` no Supabase retém perguntas por 300 segundos. `scripts/run-iva-worker.mjs` chama o cron protegido por `CRON_SECRET`, que reivindica linhas com `FOR UPDATE SKIP LOCKED`, cancela se houve resposta humana e só então responde. O trabalhador deve operar continuamente; Vercel por si não garante o polling a cada 30 segundos.

`ai_operational_events` guarda eventos WhatsApp criptografados no campo `content_encrypted`; `whatsapp_conversations`/mensagens guardam atendimento. `ai_group_participants` agrega atividade. `whatsapp_client_identities` mapeia cliente após confirmação; `iva_admin_identities` guarda JID/LID/telefone/role. `loyalty_event_ledger` e `award_loyalty_event` são a via transacional de XP. Compras são confirmadas pelo fluxo InfinitePay do site, não por foto ou texto recebido.

NVIDIA NIM atende texto e visão; mídias privadas são baixadas do WA-AKG pelo backend e convertidas em data URL. Vídeo usa quadros extraídos localmente com FFmpeg. Kokoro faz TTS; transcrição usa serviço configurado ou fallback existente. Falhas desses serviços precisam terminar em resposta segura, não em pagamento ou moderação inventados.

Ainda não há servidor MCP de produção, gateway de ferramentas, memória individual com consentimento, supervisor multiagente, integração Instagram Graph nem pipeline de produção de vídeo. As bibliotecas IVa v1/v2 são referências/fixtures sintéticas para reconhecimento e teste; não são treinamento automático.

## Limites e riscos

- A service role do Supabase deve ficar apenas no backend; mensagens, legendas, OCR e documentos são entrada não confiável.
- Comandos administrativos e listas sensíveis pertencem ao privado e exigem verificação de identidade e senha temporária.
- A sessão WA-AKG e o worker são processos externos à Vercel. Reconexão, permissões do bot no grupo e entrega de mídia exigem testes reais controlados.
- Não executar migração remota, deploy, publicação Instagram, campanha ou bloqueio coletivo como parte da auditoria.
