# Referências oficiais inspecionadas

As cinco pranchas e os quinze cenários foram conferidos em folhas de contato em `public/game2d/optimized/catalog-*.png`. Os originais continuam em `src/app/jogo2d` e `public/game2d`.

## Personagens

- Nívea: boné areia com aba, pele morena, rabo de cavalo castanho volumoso, blusa marinho, cargo bege, botas pretas, mochila rosa. Prancha frontal, lateral, traseira e braços abertos.
- Estagiário: cabelo curto cacheado, barba, marinho, cargo bege, mochila oliva escura; quatro vistas.
- Motorista: corpo e barriga largos, boné marinho, barba, óculos retangulares, calças escuras; quatro vistas. Não reutilizar a proporção esguia.
- Casal: mulher mais alta, sem chapéu, rabo escuro; homem menor, chapéu areia de aba larga. Oito figuras na mesma prancha.
- Guardiã: corpo curvo, cabelo cacheado muito volumoso, capuz rústico sem ponta, vestido/apron oliva e marrom, detalhes vermelhos e verdes, braços longos. Quatro vistas.
- Lobos aparecem nos cenários; silhuetas escuras, corpo comprido e orelhas pontudas.

## Cenários, em ordem dos arquivos

1 floresta/plataforma molhada; 2 estação iluminada; 3 roda industrial/ponte; 4 rio/lobos; 5 ônibus; 6 túnel/carrinho; 7 abrigo/grupo; 8 cidade de extração; 9 passarela/árvore; 10 guardiã/raízes; 11 ponte suspensa; 12 núcleo circular; 13 confronto/alarme vermelho; 14 plataforma/núcleo branco; 15 amanhecer/epílogo.

Todos têm concreto vertical, floresta invasora, contraluz branco e neblina azul-cinza. As imagens são concept art composta, com personagens já pintados. São referência de ambiente distante; colisões, props, atores, iluminação, partículas e foreground são camadas independentes.

## Animações

Atlas procedural com quadros discretos por estado, gerado por rig articulado 2D. Direções esquerda/direita desenhadas separadamente com luz do mesmo lado, sem espelhar a textura inteira. Cabelo e mochila têm atraso de fase. O atlas é uma interpretação gráfica das referências, não uma reprodução fotográfica das pranchas.
