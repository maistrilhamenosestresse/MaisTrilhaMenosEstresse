# Integração da Biblioteca Nivi 1.0

## Uso em produção

- `intents.json`, `glossary.json` e `policies.json` alimentam o classificador determinístico e a política de intervenção.
- `utterances.jsonl` e `dialogues.jsonl` são dados sintéticos usados apenas por validação e testes. Eles não são enviados ao provedor de IA.
- Dados dinâmicos continuam vindo de ferramentas Supabase tipadas. Exemplos sintéticos nunca confirmam preço, vaga, pagamento, presença ou reserva.
- Perguntas espontâneas usam `iva_pending_questions`, com espera de 300 segundos e reivindicação atômica por `claim_due_iva_questions`.
- Respostas humanas só cancelam a intervenção quando estiverem relacionadas e forem suficientes.
- Consultas privadas ou administrativas são respondidas no privado; listas com CPF e telefone nunca são enviadas em grupos.

## Figurinhas

`sticker_catalog.json` aponta somente para arquivos reais em `public/assets/Figurinhas-Ia`. Itens sem uma imagem individual correspondente permanecem desativados. A cartela completa não é enviada como figurinha.

O WA-AKG instalado aceita o objeto `sticker` e converte a mídia para WebP. O seletor bloqueia figurinhas em moderação, reclamações graves, pagamentos e consultas administrativas.

## Validação

```bash
npm run iva:validate
npm run iva:worker
npx vitest run src/lib/server/iva/library.test.ts src/lib/server/whatsapp-group-routing.test.ts src/lib/server/whatsapp-stickers.test.ts
npm run typecheck
```

Os diálogos são sintéticos e possuem exemplos contraditórios. O validador relata esses casos como avisos, e eles não participam automaticamente das decisões do runtime.
