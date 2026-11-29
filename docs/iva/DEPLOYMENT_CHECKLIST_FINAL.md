# Checklist final de implantação da IVa

Nenhuma etapa abaixo está autorizada apenas por existir neste documento.

## 1. Backup e inventário

- [ ] Registrar commit, build, data, responsável e janela.
- [ ] Executar backup completo do Supabase e verificar restauração em projeto isolado.
- [ ] Confirmar versionamento/criptografia do bucket de backup AWS.
- [ ] Exportar `supabase migration list --linked` e comparar com `MIGRATION_AUDIT_2026-10-15.md`.
- [ ] Salvar configuração de webhooks WA-AKG sem exportar chaves ou conteúdo privado.

## 2. Banco

- [ ] Gerar diff/dry-run; não executar migrations cujo objeto existe sem reconciliar histórico.
- [ ] Aplicar somente em homologação, em ordem numérica.
- [ ] Rodar todos os arquivos de `tests/sql/` com `ON_ERROR_STOP=1`.
- [ ] Conferir RLS e ausência de acesso `anon/authenticated` às tabelas internas.
- [ ] Repetir backup depois da homologação e antes da produção.

## 3. Variáveis obrigatórias

- [ ] Supabase: URL pública, chave publicável/anon e service role somente no backend.
- [ ] Site: `NEXT_PUBLIC_SITE_URL` canônico.
- [ ] WA-AKG: URL, sessão, API key e segredo HMAC do webhook.
- [ ] IA: chave NVIDIA e modelos; nunca expor no cliente/log.
- [ ] Voz: Kokoro URL/modelo/voz/formato; serviços opcionais desligados.
- [ ] Operação: `CRON_SECRET`, segredo MCP e chave de cifragem do assistente.
- [ ] InfinitePay: handle, URL de API e base pública oficial.
- [ ] Administradores: números normalizados, permissões e grants temporários.

Flags iniciais: fila, campanhas privadas, Instagram, Postiz, editorial, mídia, ComfyUI e Chatterbox desligados. Ativar supervisor/memória/comercial apenas após confirmar que o ambiente hospedado contém as mesmas flags aprovadas; `.env.vercel.production` local não contém essas flags e não comprova a configuração do painel Vercel.

## 4. Serviços e health checks

- [ ] Site `/`, `/agenda` e `/api/webhooks/wa-akg` (sem assinatura deve retornar 401).
- [ ] WA-AKG `CONNECTED`, sessão correta, webhook único e eventos esperados.
- [ ] Supabase: tabelas/RPCs, RLS, backup e latência.
- [ ] InfinitePay: endpoint oficial acessível; webhook nunca confirma usando apenas payload recebido.
- [ ] Kokoro: vozes e áudio Ogg/Opus válidos; fallback testado.
- [ ] Worker/cron: uma instância controlada, leases, `uncertain/dead` e alertas.

Comandos de verificação: `npm run readiness:check`, `node scripts/check-iva-runtime.mjs`, `npm test -- --run`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run security:check`.

## 5. Canário

- [ ] Um cliente e um grupo explicitamente autorizados.
- [ ] Agenda e pagamento sandbox, sem dados de produção.
- [ ] Validar cadastro, contratos, seguro, carrinho, checkout e webhook oficial.
- [ ] Repetir webhook e provar idempotência; divergência de valor deve falhar.
- [ ] Confirmar que `purchase.completed` e aviso ao administrador aparecem uma única vez e somente depois do provedor.
- [ ] Observar por 24 horas antes de ampliar público ou flags.

## 6. Rollback

- [ ] Desligar primeiro a flag do módulo afetado.
- [ ] Parar somente o worker correspondente; preservar WA-AKG e auditoria.
- [ ] Não reenviar itens `uncertain` automaticamente.
- [ ] Reverter configuração usando o backup local preparado.
- [ ] Reverter schema somente por migration revisada e após restauração testada; nunca apagar tabelas improvisadamente.
- [ ] Em incidente financeiro, bloquear checkout/campanha, preservar evidências e reconciliar no provedor antes de qualquer reenvio.

