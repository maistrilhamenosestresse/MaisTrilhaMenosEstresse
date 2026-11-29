# Biblioteca Nivi v1.0 — Mais Trilha Menos Estresse

## Conteúdo gerado

- **6,160** enunciados sintéticos únicos em `utterances.jsonl` (exemplos de linguagem, não 6160 intenções distintas).
- **5,200** cenários sintéticos em `dialogues.jsonl` (não transcrições reais de clientes).
- **70** intenções com categorias, respostas ilustrativas e fonte de dados em `intents.json`.
- Glossário temático em `glossary.json`.
- Políticas operacionais em `policies.json`.
- Catálogo inicial de figurinhas em `sticker_catalog.json` (sem imagens, caminhos a vincular à pasta `launch`).

## Avisos importantes

A biblioteca foi criada a partir do escopo descrito na conversa, **sem acesso direto aos bancos de dados nem validação integral dos repositórios**. As respostas são modelos de linguagem e não contêm preços, vagas, horários, nomes de participantes ou fatos dinâmicos confirmados.

Os exemplos foram expandidos por combinações linguísticas e cenários: há variedade superficial e repetições semânticas. Não são 5 mil intenções independentes nem 5 mil conversas humanas autênticas. Revise a qualidade antes de usar em fine-tuning.

## Integração recomendada

1. Indexar `intents.json` e `glossary.json` como catálogo de intenção, com aliases e revisão humana.
2. Usar `utterances.jsonl` para testes de classificação e avaliação, não despejar todos os exemplos no prompt.
3. Usar `dialogues.jsonl` como cenários sintéticos de testes automatizados.
4. Implementar retrieval da documentação oficial, separado das ferramentas tipadas de consulta Supabase.
5. Configurar worker persistente com prazo de 300 segundos, deduplicação e cancelamento por resposta humana relevante.
6. Importar figurinhas reais da pasta `launch`, validar WebP e suporte do WA-AKG.
7. Não divulgar CPF, telefone, listas de passageiros ou financeiro no grupo.

## Exemplos de leitura em TypeScript

Cada linha JSONL é um objeto JSON independente. Para importação use um leitor de linhas (stream) e `JSON.parse(line)`. Campos `intent`, `source` e `expected_action` permitem indexação e testes.

## Fontes de dados

- `public`/`knowledge`: texto institucional ou documento aprovado;
- `live`: consulta atualizada no banco;
- `private`: requer autenticação e resposta privada;
- `admin_private`: autorização administrativa e canal privado;
- `external`: dados externos atualizados;
- `escalate`/`urgent`/`deny`: fluxo de segurança, não geração livre.
