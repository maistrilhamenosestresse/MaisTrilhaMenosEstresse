# Auditoria de migrations da IVa — 2026-10-15

Auditoria somente leitura. Nenhuma migration foi aplicada. O PostgREST confirmou os objetos indicados como “observados”, mas não expõe `supabase_migrations.schema_migrations`; portanto, antes de qualquer `db push`, comparar o histórico pelo CLI vinculado e gerar o SQL de dry-run. Objeto existente não prova que a migration está registrada no histórico.

| Migration | Funcionalidade dependente | Evidência atual | Classificação |
| --- | --- | --- | --- |
| `202610080001` | configurações, eventos, participantes, ações e relatórios da assistente | operação atual e readiness aprovados | OPERACIONAL |
| `202610080002` | conteúdo/relatório diário cifrado | colunas não verificadas individualmente | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610090001` | vínculo WhatsApp, desafio, XP, ranking e indicação | vínculo/gamificação em uso | OPERACIONAL |
| `202610100001` | busca normalizada de cliente por telefone | ativação existente; função não enumerável via REST | OPERACIONAL com histórico a conferir |
| `202610130001` | conversas, mensagens e avaliações | tabela observada com 41 conversas | OPERACIONAL |
| `202610130002`–`004` | personalidade e monitoramento/configuração de grupos | runtime atual | OPERACIONAL |
| `202610130005` | contexto JSON da conversa | seis cenários reais aprovados | OPERACIONAL |
| `202610140001`–`002` | perguntas pendentes e espera de cinco minutos | código/testes; RPC não verificada externamente | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610140003` | identidades e papéis administrativos | tabela observada; 2 identidades | OPERACIONAL |
| `202610140004` | política e auditoria de figurinhas | tabela observada; remoção de terceiros não suportada | OPERACIONAL apenas no modo consultivo |
| `202610140005` | jobs e outbox | tabelas observadas; fila local continua desligada | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610140006` | consentimento e memória | tabelas observadas | OPERACIONAL no fluxo local atual; ativação hospedada a conferir |
| `202610140007` | funil e interesses comerciais | tabela observada | OPERACIONAL para entrada individual autorizada |
| `202610140008`–`009` | recibos, entrega incerta e revisão administrativa | tabelas observadas; garantia externa exatamente-uma-vez não existe | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610140010` | rascunhos editoriais | tabela observada; flag desligada | BLOQUEADO |
| `202610140011` | fila de mídia/vídeo | tabela observada; serviço externo e flag desligados | BLOQUEADO |
| `202610140012` | consentimentos, campanhas e audiência privada | três tabelas observadas; disparos bloqueados | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610140013` | grants/sessões administrativas temporárias | tabelas observadas; testes de uso único aprovados | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610140014` | cupom individual campanha/agenda/cliente | teste SQL isolado com rollback aprovado | HOMOLOGADO EM AMBIENTE ISOLADO |
| `202610140015` | seleção persistente do grupo comercial por JID | tabela observada; grupo oficial não comprovado na sessão | BLOQUEADO |
| `202610150001` | merge atômico de contexto entre processos | teste PostgreSQL em dois processos aprovado; RPC remota não consultada para evitar escrita | HOMOLOGADO EM AMBIENTE ISOLADO |

## Gate obrigatório antes de aplicar

1. Executar `supabase migration list --linked` com autorização e salvar a saída.
2. Comparar checksums/versões com este diretório; não reaplicar cegamente objetos existentes.
3. Fazer backup verificado e teste de restauração.
4. Executar dry-run/diff e revisar especialmente renomes de `whatsapp_pending_admin_questions` para `iva_pending_questions`.
5. Aplicar somente migrations realmente ausentes, em ordem, primeiro em homologação.
6. Reexecutar SQL, RLS, testes da aplicação e health checks antes de considerar produção.

