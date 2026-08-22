# Backups e restauração

## Conteúdo protegido

- tabelas operacionais do Supabase;
- usuários do Supabase Auth;
- documentos e metadados;
- histórico financeiro, inclusive tabelas legadas;
- manifesto das mídias;
- espelho incremental dos objetos da AWS.

## Rotinas

- `/api/cron/backup`: cria o backup lógico e o manifesto.
- `/api/cron/backup-verify`: verifica checksum, estrutura e amostras de mídia.
- `/api/admin/backup`: execução manual autenticada.
- `/api/admin/backup/verify`: verificação manual autenticada.

O bucket de backup deve ser diferente do bucket de mídia, com versionamento, criptografia e bloqueio de acesso público. A política de retenção é configurada pelo script `npm run backup:setup-bucket`.

## Restauração

1. Escolha um backup cujo registro esteja como verificado.
2. Baixe o manifesto e confira o SHA-256.
3. Restaure primeiro em um projeto Supabase isolado.
4. Valide Auth, clientes, reservas, pagamentos, contratos e referências AWS.
5. Execute testes funcionais antes de apontar o domínio.

Um backup só é confiável depois de um teste de restauração. Nunca execute o primeiro teste diretamente no ambiente principal.
