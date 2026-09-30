# Worker de recompensa do jogo

1. Crie um namespace KV e substitua `CONFIGURE_KV_NAMESPACE_ID` em `wrangler.toml`.
2. Cadastre o segredo com `npx wrangler secret put GAME_REWARD_SECRET`.
3. Ajuste `DISCOUNT_PERCENT` e `DISCOUNT_VALID_DAYS`.
4. Publique com `npx wrangler deploy` e encaminhe `/api/game/win` para o Worker.

O site principal já possui o mesmo contrato no Route Handler Next.js e registra os cupons na tabela `game_reward_claims`.
