# Índice técnico do projeto

Este documento é a porta de entrada para manutenção. Ele descreve onde cada responsabilidade está localizada e quais arquivos merecem atenção antes de uma mudança.

## Pastas principais

| Pasta | Responsabilidade | Leia também |
| --- | --- | --- |
| `src/app` | Páginas, layouts e Route Handlers do Next.js | `src/app/README.md` |
| `src/components` | Componentes visuais e módulos do painel | `src/components/README.md` |
| `src/lib` | Regras compartilhadas, integrações e serviços de servidor | `src/lib/README.md` |
| `src/store` | Estado persistido do carrinho | `src/store/README.md` |
| `src/utils` | Clientes Supabase para navegador, servidor e proxy | `src/utils/README.md` |
| `scripts` | Migração, verificação, backup e preparação de infraestrutura | `scripts/README.md` |
| `supabase` | Histórico imutável de migrations PostgreSQL | `supabase/README.md` |
| `infra` | Worker assíncrono da importação do Google Fotos | `infra/README.md` |
| `docs` | Arquitetura, segurança e manuais operacionais | `docs/README.md` |

## Jornadas públicas

- `/`: apresentação, avaliações e atalhos principais.
- `/agenda`: catálogo por mês e entrada no carrinho.
- `/carrinho`: participantes e composição da compra.
- `/checkout`: autenticação por e-mail, benefícios e pagamento InfinitePay.
- `/cadastro`: ficha, termos, assinatura e criação do cliente.
- `/contratos`: acesso aos documentos assinados.
- `/album`: autenticação e acesso aos álbuns das trilhas compradas.
- `/avaliacoes`, `/sobre`, `/contato`, `/termos-de-uso` e `/politica-de-cookies`: conteúdo institucional e legal.

## Áreas administrativas

- `src/app/admin/page.tsx`: composição principal do painel.
- `src/components/admin/AdminAgendasTab.tsx`: agenda e publicação de trilhas.
- `src/components/admin/AdminReservationsTab.tsx`: reservas, lista de embarque e status.
- `src/components/admin/AdminClientsTab.tsx`: clientes e avaliações.
- `src/components/admin/AdminFinancesTab.tsx`: custos, receitas e relatórios.
- `src/components/admin/GamificacaoDashboard.tsx`: pontos, ajustes e equilíbrio de fidelidade.
- `src/app/admin/albuns/page.tsx`: criação, importação, publicação e exclusão de álbuns.
- `src/app/admin/contratos/page.tsx`: consulta e download de contratos.

## APIs por domínio

- `api/checkout`, `api/checkout-infinitepay` e `api/webhooks/infinitepay`: pagamentos.
- `api/clients`, `api/auth` e `api/create-reserva`: cadastro e reserva.
- `api/contracts`: contratos, convites e PDFs.
- `api/album`, `api/ai` e `api/admin/albums`: mídia e reconhecimento facial.
- `api/admin`: operações autenticadas do painel.
- `api/cron`: backup, verificação e aniversários.

## Arquivos que concentram regras sensíveis

- `src/lib/server/auth.ts`: autenticação e autorização.
- `src/lib/server/request.ts`: origem, corpo, limites e validação comum.
- `src/lib/server/provider-payment-processing.ts`: efeitos transacionais de pagamentos confirmados.
- `src/lib/server/infinitepay*.ts`: criação e confirmação InfinitePay.
- `src/lib/server/admin-sensitive-session.ts`: sessão curta para operações protegidas do administrador.
- `src/lib/server/album-access-token.ts`: autorização temporária das mídias reconhecidas.
- `src/lib/server/backup.ts`: geração e armazenamento dos backups.
- `src/lib/album-media.ts`: classificação pública ou protegida de fotos e vídeos.

## Regra para mudanças

Antes de editar um fluxo, localize a página, o Route Handler, o serviço em `src/lib/server` e a migration relacionada. Uma alteração só está pronta quando typecheck, lint, build e verificações de segurança passam.

## Interface pública

O sistema visual, os assets compartilhados, os componentes 3D e o roteiro de validação do redesign estão documentados em `docs/REDESIGN_SITE_2026.md`.

A integração dos percursos reais com Google Maps 3D, a configuração da chave, os formatos GPX/GeoJSON e o checklist de cobertura estão em `docs/GOOGLE_MAPS_3D.md`.
