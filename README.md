# Mais Trilha Menos Estresse

Plataforma oficial de operação e vendas da Mais Trilha Menos Estresse. O projeto reúne site público, agenda, carrinho, checkout InfinitePay, cadastro, contratos, álbuns protegidos, reconhecimento facial, painel administrativo, gamificação, comunicação e backups.

## Comece pelo índice

- [Índice técnico do projeto](docs/PROJECT_INDEX.md)
- [Arquitetura e fluxos](docs/ARCHITECTURE.md)
- [Segurança e privacidade](docs/SECURITY.md)
- [Pagamentos InfinitePay](docs/PAYMENTS.md)
- [Álbuns, AWS e reconhecimento facial](docs/ALBUMS.md)
- [Backups e restauração](docs/BACKUPS.md)
- [Deploy e operação](docs/DEPLOYMENT.md)
- [Manutenção](docs/MAINTENANCE.md)
- [Auditoria do release final](docs/RELEASE_AUDIT_2026-08-22.md)
- [Importação do Google Fotos](docs/GOOGLE_PHOTOS_IMPORT.md)

## Arquitetura resumida

- **Next.js 16:** páginas, APIs e renderização da aplicação.
- **Supabase:** autenticação e dados leves, como clientes, reservas, agenda, contratos, pontos, auditoria e metadados.
- **AWS S3:** imagens, vídeos, assinaturas, contratos e backups.
- **AWS Rekognition:** indexação e pesquisa facial dos álbuns autorizados.
- **InfinitePay:** único provedor ativo para Pix e cartão.
- **Google Fotos:** importação administrativa assíncrona e seletiva para a AWS.

As tabelas e migrations antigas da Asaas são mantidas somente para preservar histórico financeiro e permitir restauração de backups. Não existe checkout, webhook, conciliação ou chamada ativa para a Asaas.

## Ambiente local

1. Use uma versão LTS do Node.js compatível com Next.js 16.
2. Copie `.env.example` para `.env.local` e preencha os valores do ambiente.
3. Instale as dependências com `npm ci`.
4. Em um banco novo, aplique todas as migrations em ordem pelo Supabase CLI ou painel SQL. Para aplicar um arquivo específico neste workspace, use `npm run db:migrate -- supabase/migrations/ARQUIVO.sql`.
5. Inicie com `npm run dev`.

O servidor padrão abre em `http://localhost:3000`. Para testar no celular, execute o Next.js expondo o host da rede local e use o IP do computador.

## Validação antes de publicar

```bash
npm run security:check
npm run test
npm run typecheck
npm run lint
npm run build
npm run readiness:check
```

O comando `npm run verify` executa as verificações locais principais. O `readiness:check` também valida os serviços externos configurados e deve ser usado no ambiente correto, sem copiar segredos para o terminal ou para o Git.

## Regras operacionais importantes

- Nunca versionar `.env`, dumps, credenciais OAuth, arquivos pessoais ou backups.
- Mídias novas devem ser armazenadas na AWS; o Supabase guarda somente metadados e referências.
- Toda confirmação financeira deve ser reconfirmada no servidor pela API da InfinitePay.
- Alterações de saldo e pontos devem ocorrer pelas funções transacionais do banco.
- O reconhecimento facial exige login, acesso à trilha, consentimento explícito e autorização temporária assinada.
- As migrations históricas não devem ser apagadas nem reescritas depois de aplicadas.

## Autoria

Idealização, direção do produto e desenvolvimento principal: **Wellington Ferreira de Oliveira**.

Consulte o [aviso de autoria e manutenção](NOTICE.md) antes de redistribuir ou alterar o projeto.
