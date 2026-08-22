# Componentes

- `admin`: módulos visuais do painel administrativo.
- `album`: câmera, carrossel e apresentação de mídia.
- `contracts`: assinatura responsiva.
- `legal`: aceite e textos ligados à contratação.
- `privacy`: consentimento de cookies e preferências.

Componentes devem receber dados já autorizados. Regras financeiras, acesso administrativo e credenciais pertencem a `src/lib/server` ou a Route Handlers, nunca ao componente.
