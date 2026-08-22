# Scripts operacionais

- `apply-supabase-migration.mjs`: aplica uma migration informada explicitamente, evitando repetir acidentalmente um arquivo antigo.
- `verify-production-readiness.mjs`: verifica serviços e estrutura do ambiente.
- `security-check.mjs`: bloqueia regressões e arquivos proibidos.
- `setup-backup-bucket.mjs`: prepara o bucket de backup.
- `migrate-*-to-s3.mjs`: migra mídias antigas para AWS.
- `repair-media-urls.mjs`: corrige referências depois da migração.
- `sync-media-manifest-to-supabase.mjs`: sincroniza o manifesto.
- `setup-google-photos-import-worker.mjs`: provisiona fila e worker da importação.

Scripts usam variáveis locais e podem alterar serviços externos. Leia o arquivo e confirme o ambiente antes de executá-los.
