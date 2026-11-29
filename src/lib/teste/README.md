# Dossiê técnico — Moderação inteligente para WhatsApp

## Entrega

- `moderation.ts`: léxico PT-BR/EN tipado, gerado deterministicamente, com milhares de expressões, gravidade inicial, sinais contextuais e busca de candidatos.
- `CODEX_PROMPT.md`: instruções de integração, testes, segurança, políticas e exemplos.

## Princípios

1. **Léxico não é decisão**. A correspondência de uma frase gera candidatos para um classificador contextual, não uma punição.
2. **Ameaça crítica não depende de histórico**. A avaliação de risco imediato e a notificação humana têm prioridade.
3. **Não punir relato, citação ou vítima**. Mensagens de denúncia devem receber acolhimento e triagem.
4. **Sem fechamento fictício**. O grupo só é anunciado como restrito após confirmação do adaptador WhatsApp.
5. **Privacidade**. Armazenar o mínimo necessário, limitar acesso e definir retenção.
6. **Não discriminar dialetos**. Gírias regionais são sinais de linguagem, não evidência de agressão.
7. **Padrões sintéticos não equivalem a validação**. Avaliar com testes reais e revisão humana.

## Como usar

Importe `moderationLexicon`, `contextualSignals`, `protectedContexts` e `findCandidates` de `moderation.ts`. Os registros são metadados de triagem. Não carregue todo o léxico no prompt do LLM; use busca, regras e poucos candidatos contextualizados.

A geração é determinística; versões futuras devem registrar alterações e revisar falsos positivos.
