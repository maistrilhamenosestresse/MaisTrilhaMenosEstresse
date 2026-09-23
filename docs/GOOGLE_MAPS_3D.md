# Google Maps 3D nos percursos

Responsável pelo projeto: Wellington Ferreira de Oliveira.

## O que foi integrado

O site usa o **3D Maps da Maps JavaScript API** na agenda e na página de cada aventura. O componente lê somente coordenadas confirmadas na tabela `trilha_gpx`, desenha o percurso em laranja e cria marcadores a partir dos waypoints do GPX/GeoJSON.

Se o 3D não concluir a renderização, o componente tenta o mapa 2D em satélite com o mesmo GPX, sem inventar trajeto. A troca também pode ser iniciada pelo botão **Ver em satélite**. O modo alternativo usa as bibliotecas `maps`, `core` e `marker` da mesma Maps JavaScript API. Ele pode gerar consumo adicional; acompanhe as métricas e quotas no Google Cloud.

Sem GPX confirmado, a interface informa que o percurso ainda não foi publicado. Ela não cria uma rota aproximada, não consulta rotas de carro e não apresenta uma ilustração como orientação de trilha.

Arquivos principais:

- `src/components/site/AdventureMap3D.tsx`: mapa, controles, marcadores e passeio de câmera.
- `src/lib/trail-map.ts`: validação, conversão GPX/GeoJSON e simplificação visual.
- `src/components/admin/MediaUploadSection.tsx`: envio do percurso no painel.
- `src/app/agenda/page.tsx`: mapa único para os resultados filtrados.
- `src/app/agenda/[id]/page.tsx`: mapa da aventura selecionada.

## Configuração local

Adicione no `.env.local`, na raiz do projeto:

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=sua_chave_publica_do_navegador
```

Reinicie `npm run dev` depois de alterar uma variável `NEXT_PUBLIC_`. O Next.js incorpora esse valor no bundle do navegador durante o build.

## Configuração na Vercel

1. Abra o projeto na Vercel.
2. Entre em **Settings > Environment Variables**.
3. Cadastre `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` nos ambientes necessários.
4. Faça um novo deploy, pois variáveis `NEXT_PUBLIC_` são definidas durante o build.

## Google Cloud

O projeto precisa ter a **Maps JavaScript API** habilitada e uma conta de faturamento vinculada. Esta implementação não habilita APIs, faturamento ou limites automaticamente.

Na chave usada pelo site, configure:

### Restrição de aplicativo

Tipo: **Websites (HTTP referrers)**.

Referências recomendadas:

```text
http://localhost:3100/*
http://192.168.1.25:3100/*
https://www.maistrilhasmenosestresse.com/*
https://maistrilhasmenosestresse.com/*
```

Adicione o domínio de preview da Vercel somente se previews precisarem carregar o mapa. Evite um curinga amplo para todos os projetos da conta.

### Restrição de API

Permita somente **Maps JavaScript API**. Não use esta chave pública em serviços administrativos ou rotinas de servidor.

### Consumo

No Google Cloud, configure orçamento, alertas e quotas adequados ao tráfego esperado. O componente reduz carregamentos porque:

- só monta um mapa por vez;
- no celular exige a ação “Carregar mapa 3D”;
- no desktop carrega apenas quando se aproxima da área visível;
- não monta o mapa quando não existe GPX.

Referências oficiais:

- [Visão geral do 3D Maps](https://developers.google.com/maps/documentation/javascript/3d/overview)
- [Configurar a Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/get-api-key)
- [Segurança de chaves](https://developers.google.com/maps/api-security-best-practices)
- [Uso e faturamento](https://developers.google.com/maps/documentation/javascript/usage-and-billing)
- [Cobertura 3D](https://developers.google.com/maps/documentation/javascript/3d/coverage)

## GPX e pontos de interesse

No painel administrativo, edite uma trilha e envie `.gpx`, `.geojson` ou `.json` na seção **Mapa da Trilha (GPX)**.

O importador preserva:

- cada segmento `<trkseg>` como um percurso separado;
- `<rtept>` quando o arquivo contém uma rota em vez de uma trilha;
- `<wpt>` como ponto selecionável;
- nome, descrição, tipo/símbolo, altitude e link de foto presentes no waypoint.

Tipos reconhecidos pelo nome, símbolo ou campo `kind`:

- início/partida;
- chegada/final;
- cachoeira;
- mirante;
- ponto genérico.

No GeoJSON, uma foto autorizada pode ser informada em `properties.photo_url` ou `properties.image`, sempre com URL HTTPS. Início e chegada são derivados diretamente dos extremos do percurso quando não existem como waypoints.

O banco mantém o arquivo convertido completo. Para o navegador, pontos redundantes são reduzidos apenas durante a renderização, preservando o formato e os pontos relevantes do traçado.

## Limitações e verificação

O Google informa que o relevo 3D está disponível mundialmente, mas a superfície fotorealista (árvores, construções e outros volumes) tem cobertura limitada e atualizada continuamente. Portanto, verifique cada destino na página oficial de cobertura e no próprio site antes de anunciar uma experiência fotorealista.

Se a superfície 3D local for insuficiente, o mapa continua exibindo o relevo e o percurso confirmado. O texto de segurança deixa claro que a visualização não substitui o guia, o GPX original nem orientação de campo.

No iPhone, a disponibilidade do renderizador 3D depende do Safari, do aparelho, da aceleração gráfica, da conexão e da cobertura. O componente aguarda o estado de renderização do Google e limita o carregamento a 15 segundos em dispositivos de toque; em falha, tenta o modo satélite. Isso evita um carregamento infinito, mas não garante 3D em todos os iPhones. Teste em um aparelho físico antes de declarar suporte visual completo.

Checklist por aventura:

1. Confirmar que o GPX pertence à trilha, não ao deslocamento rodoviário.
2. Abrir a aventura no desktop e no celular.
3. Conferir início, chegada e todos os waypoints.
4. Comparar o traçado laranja com o GPX de origem.
5. Testar zoom, norte, restaurar, tela cheia e passeio.
6. Testar com preferência de movimento reduzido.
7. Conferir se a rolagem da página continua normal sobre o mapa.
8. Conferir atribuições do Google, que não podem ser removidas ou cobertas.
