# Biblioteca IVa 2.0 — interpretação contextual (pt-BR)

## Conteúdo
- `base_v1/`: biblioteca anterior, incluída sem alterações.
- `context_dialogues_64000.jsonl`: **64.000 diálogos sintéticos de 3 turnos** com contexto, interpretação, riscos e ações.
- `context_utterances_80000.jsonl`: **80.000 enunciados sintéticos parametrizados**.
- `parameters.json`: campos, regras, guardrails, decisões e arquitetura de processamento.
- `user_cases_review.json`: exemplos enviados pelo usuário, com análise conservadora.
- `schema_example.json`: estrutura de evento e decisão.
- `stats.json`: contagens verificáveis e limitações.

## Volume
- Diálogos: 64,000; enunciados: 80,000.
- Contagem aproximada de palavras em registros JSONL (inclui nomes de campos, não representa palavras únicas): 4,853,675.
- Estes exemplos são **sintéticos e combinatórios**, com reutilização de frases, e não equivalem a milhões de situações humanas independentes.

## Uso correto
1. Use o material como **banco de testes, cobertura de variantes e protótipo de classificação**, não como verdade para treinamento automático.
2. Recolha amostras reais com base legal, minimização, proteção e revisão humana; crie conjuntos de validação separados.
3. Combine heurísticas, modelo contextual e políticas determinísticas; não bloqueie grupos por palavras isoladas.
4. Eventos devem ser processados continuamente por webhook + fila, e não por polling a cada segundo.
5. Em ameaça crível e iminente, **não aguarde 5 minutos**: escale imediatamente.
6. Consultas de trilhas, reservas e presença devem ser feitas no Supabase em tempo real, com autorização.
7. Mantenha dados pessoais fora dos prompts, logs e grupos sempre que possível.

## Importação
- JSONL: leia linha por linha e valide schema; não injete todos os registros no prompt.
- Indexe documentos factuais em busca/RAG; exemplos sintéticos devem ficar em testes e avaliação.
- Adicione `parameters.json` ao mecanismo de regras com configuração versionada.

## Aviso
Nenhuma base sintética garante detecção perfeita de racismo, assédio ou ameaças. Falsos positivos e falsos negativos exigem testes, auditoria e revisão humana.
