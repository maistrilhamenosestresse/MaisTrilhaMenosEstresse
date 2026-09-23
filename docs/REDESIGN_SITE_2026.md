# Redesign do site público — 2026

Este documento registra a implementação visual das jornadas públicas do Mais Trilha Menos Estresse. A regra principal é simples: a apresentação pode evoluir, mas preços, vagas, participantes, autenticação, pagamentos, autorizações e dados privados continuam vindo dos fluxos reais do sistema.

## Rotas cobertas

| Jornada | Rota | Fonte dos dados |
| --- | --- | --- |
| Início | `/` | agendas e disponibilidade reais |
| Aventuras | `/agenda` | Supabase e API de disponibilidade |
| Detalhe | `/agenda/[id]` | agenda, mídia, vagas e carrinho existentes |
| Carrinho | `/carrinho` | store persistido e revalidação existente |
| Checkout | `/checkout` | identificação, participantes e InfinitePay existentes |
| Sobre | `/sobre` | conteúdo institucional e mídia autorizada |
| Avaliações | `/avaliacoes` | somente avaliações aprovadas |
| Contato | `/contato` | canais oficiais do projeto |
| Álbum | `/album` | autenticação por código e acesso autorizado |
| Termos | `/termos-de-uso` | conteúdo jurídico já existente |
| Cookies | `/politica-de-cookies` | preferências e consentimento existentes |

## Sistema visual

Os tokens globais e os componentes editoriais estão em `src/app/site.css`. As cores-base são azul-marinho `#101C29`, azul secundário `#172B3F`, marfim `#F4F1E9`, laranja `#F47C2C`, laranja escuro `#B94912`, verde-sálvia `#889579` e texto `#132431`.

O cabeçalho compartilhado está em `src/components/Navigation.tsx`. O rodapé e o acesso às preferências de cookies estão em `src/components/site/SiteFooter.tsx`. Dados visuais e links oficiais compartilhados ficam em `src/components/site/site-data.ts`.

## Fotografias e referências

- As fotografias institucionais apontam para o acervo público já hospedado no bucket AWS do projeto.
- A antiga composição ilustrativa foi retirada das páginas públicas; o PNG e o WebP correspondentes ficam apenas em `design-references`, para histórico visual.
- Os mockups em `design-references/site-atualizacao` são referências locais de composição. Eles ficam fora de `public`, estão ignorados pelo Git e não são entregues ao navegador.
- O arquivo local `design-references/Mais-Trilha-Todas-as-Imagens.zip` é a origem entregue para a comparação visual. Não deve ser carregado pelo navegador nem enviado ao repositório.
- Fotos de aventuras, galeria, avaliações e álbuns continuam vindo dos dados reais e das regras de acesso existentes.
- A agenda de Acuruí ainda não tem fotos no campo `images`. Enquanto a fotografia original autorizada não estiver cadastrada, a home usa um recorte via CSS do `flyer_url` público da própria aventura (`2fda4ac3-8f26-4c61-a0b4-1653515e0616`) para evitar publicar mídia local nova. Quando houver foto limpa no banco, ela tem prioridade automaticamente.

Ao trocar uma imagem compartilhada, altere somente o endereço correspondente em `src/components/site/site-data.ts`. Imagens de uma aventura devem continuar sendo administradas pelo fluxo de agenda, sem hardcode na página pública.

## Componentes tridimensionais

As cenas usam Three.js e mantêm fallback acessível. Bota e bússola usam os modelos e as texturas fornecidos pelo proprietário, preservados localmente em `design-references/3d-assets-source`, enquanto o relevo é procedural:

- `TerrainExplorer.tsx`: relevo ilustrativo da agenda, rota, água e marcadores.
- `InteractiveBoot.tsx`: carrega `public/models/boot/scene.gltf`, com controles de rotação, solado e conteúdo HTML equivalente.
- `InteractiveCompass.tsx`: carrega `public/models/compass/scene.gltf`, com mapa, corpo, mostrador e controle de orientação.

### Origem e licença dos modelos

| Arquivo publicado | Fonte local | Licença | Tamanho aproximado |
| --- | --- | --- | --- |
| `models/boot/scene.gltf` | `images/3d/bota` | Fornecida pelo proprietário; origem a documentar | 2,54 MB no GLB mestre |
| `models/compass/scene.gltf` | `images/3d/bussula` | Fornecida pelo proprietário; origem a documentar | 8,54 MB no GLB mestre |

Execute `npm run assets:build-3d` para corrigir os caminhos de materiais, otimizar as texturas e recompilar os modelos. O processo preserva os arquivos-fonte locais, gera os mestres GLB em `design-references/3d-compiled` e publica glTF com texturas externas. A versão externa evita URLs `blob:` durante a decodificação e mantém a política CSP restritiva do site. Fontes e mestres são ignorados pelo Git; as versões web já compiladas permanecem no repositório e são suficientes para build e deploy.

Todos os componentes importam Three.js apenas no cliente, limitam a densidade de pixels, descartam geometrias e materiais ao desmontar e tratam perda de contexto WebGL. Em dispositivos de toque, bota e bússola só carregam após intenção do usuário. A interface principal permanece utilizável quando WebGL falha.

### Ajustes de câmera e luz

- Câmera, enquadramento e luz da bússola: início do efeito em `InteractiveCompass.tsx`.
- Câmera, materiais, luz e posição inicial da bota: início do efeito em `InteractiveBoot.tsx`.
- Câmera, geometria e rota do relevo: início do efeito em `TerrainExplorer.tsx`.

Mantenha o campo de visão entre 30 e 40 graus e valide em 360, 390, 768, 1024, 1440 e 1920 pixels depois de qualquer ajuste.

## Movimento e acessibilidade

As animações editoriais usam Framer Motion já presente no projeto; os tempos e estados visuais compartilhados ficam no CSS. `prefers-reduced-motion` deve continuar desativando movimentos decorativos. Não prenda a rolagem da página dentro de canvas e não remova labels, foco visível, `aria-expanded`, alternativas HTML ou botões de restauração.

O menu móvel funciona como diálogo, fecha por Escape e devolve o foco. Os filtros da agenda permanecem na URL. Avaliações longas podem ser expandidas, e filtros não alteram a moderação: apenas registros aprovados são exibidos.

## Verificação

Antes de publicar, execute:

```text
npm run typecheck
npm run lint
npm run test
npm run build
```

Depois, confira manualmente as rotas acima em desktop e celular, incluindo navegador sem WebGL, redução de movimento, retorno do histórico, carrinho persistido, pagamento em ambiente de teste e acesso autorizado ao álbum. Nunca use uma cobrança real como teste visual.

Para conferir transbordamento e composição do início em 320, 360 e 390 px no Chrome local, use `node scripts/qa-mobile-capture.mjs`. Para testar o percurso de Acuruí em 390 px, informe a URL local do detalhe como primeiro argumento e `map` ou `map2d` como segundo. As capturas ficam em `output/visual-qa` e não são publicadas.

## Autoria

Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira.
