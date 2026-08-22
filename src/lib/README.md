# Biblioteca da aplicação

Arquivos na raiz de `lib` contêm regras puras ou integrações compartilhadas. A subpasta `server` é exclusiva do servidor e pode usar segredos.

## Módulos principais

- `aws.ts`: clientes S3 e Rekognition.
- `album-media.ts`: classificação de privacidade de fotos e vídeos.
- `contracts.ts`: versões e textos contratuais.
- `gamification.ts`: regras de pontos e descontos.
- `registration-validation.ts`: normalização e validação cadastral.
- `upload-media-client.ts`: preparação segura de upload no navegador.
- `server/auth.ts`: autenticação e autorização.
- `server/infinitepay*.ts`: pagamento.
- `server/backup*.ts`: backup e verificação.

Módulos em `server` devem importar `server-only` quando não forem Route Handlers.
