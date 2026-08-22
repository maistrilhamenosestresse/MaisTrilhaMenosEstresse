# Estado do navegador

`cartStore.ts` mantém o carrinho e participantes com Zustand. O conteúdo persistido melhora a retomada da compra, mas não é fonte confiável para preço, disponibilidade ou pagamento. O servidor recalcula e valida tudo antes de criar reservas.
