# Candidatos externos — triagem, não integração

Consulta em 2026-10-14 às páginas primárias indicadas. Nenhum pacote abaixo foi instalado, nenhum peso foi baixado e nenhum token externo foi configurado. Datas de commits, issues abertos, latência, custo e consumo **no hardware deste projeto** ainda exigem medição; ausência desses números não deve ser interpretada como aprovação.

| Candidato e fonte | Linguagem/licença verificada | Adequação preliminar e superfície de ataque | Decisão |
| --- | --- | --- | --- |
| [Awesome LLM Apps](https://github.com/Shubhamsaboo/awesome-llm-apps) | Exemplos principalmente Python; Apache-2.0 | Padrões de agentes; código de terceiros requer revisão caso a caso | Referência, não dependência |
| [LangGraph.js](https://github.com/langchain-ai/langgraphjs) | TypeScript; MIT no pacote principal | Checkpoint e orquestração; adicionaria runtime/dependências e acesso a ferramentas | Avaliar somente após gateway e testes de isolamento |
| [MCP Servers oficiais](https://github.com/modelcontextprotocol/servers) | Misto; Apache-2.0 para novas contribuições e MIT legado, conforme repositório | Exemplos de protocolo, não autorização pronta para clientes | Referência para interface, gateway próprio |
| [Mem0](https://github.com/mem0ai/mem0) | Python e SDK TS; hosting próprio documentado; licença de código/pesos ainda revisar por componente | Recuperação de preferências; risco de perfilamento e duplicação do Supabase | Pendente de consentimento, deleção e benchmark |
| [Graphiti MCP](https://github.com/getzep/graphiti/blob/main/mcp_server/README.md) | Python; MCP experimental, requer banco grafo/LLM; núcleo Apache-2.0 | Mais infraestrutura e telemetria; não justificado para fase 1 | Adiar |
| [Instagram MCP mcpware](https://github.com/mcpware/instagram-mcp) | Repositório declara MIT/TS; requisitos Graph API e escopos | Ferramentas de publicação/DM elevam risco; permissões Meta não verificadas nesta conta | Não conectar sem auditoria de código e escopos |
| [Postiz solicitado](https://github.com/operaro/postiz) | Fork de [upstream Postiz](https://github.com/gitroomhq/postiz-app); AGPL-3.0 declarado | Stack Next/Nest/Prisma/Redis, operação pesada e obrigações AGPL | Não instalar o fork; avaliar upstream só após necessidade real |
| [ComfyUI](https://github.com/Comfy-Org/ComfyUI) | Python; GPL-3.0 | API e fila criativa; execução isolada, modelos/plugins e GPU aumentam ataque/custo | Laboratório, não webhook |
| [Wan 2.2](https://github.com/Wan-Video/Wan2.2) | Python; repositório declara Apache-2.0 para modelos, sujeito a termos detalhados | Vídeo requer GPU/armazenamento substanciais; licença de cada peso e conteúdo a verificar | Adiar até hardware/consentimento de imagem |
| [Chatterbox](https://github.com/resemble-ai/chatterbox) | Python; oferece pacote PT-BR de 500M parâmetros; licença dos pesos ainda revisar separadamente | TTS alternativo com custo de GPU/latência; risco de clonagem de voz sem autorização | Benchmark A/B futuro, Kokoro permanece |
| [TTS-Audio-Suite](https://github.com/diodiogod/TTS-Audio-Suite) | Não verificado nesta rodada | Laboratório de voz, potencial duplicação | Não instalar |
| [OmniVoice Studio](https://github.com/Galest/OmniVoice-Studio) | Não verificado nesta rodada | Licenças e requisitos a confirmar | Não instalar |
| [Duix-Avatar](https://github.com/duixcom/Duix-Avatar), [Handy](https://github.com/cjpais/Handy) | Não verificados nesta rodada | Avatar/dictado fora do caminho crítico WhatsApp | Não instalar |

Instagram: a documentação oficial da Meta não ficou acessível nesta consulta; por isso **nenhum escopo, permissão ou operação de publicação é dado como aprovado**. O caminho proposto é Graph API oficial, conta profissional, OAuth e aprovação explícita no painel antes de qualquer post. Sem credenciais Meta e revisão da documentação oficial, fase 5 permanece bloqueada.

Critérios de decisão pendentes para cada candidato: último commit e issues relevantes, licença de código e de pesos, RAM/VRAM e CPU/GPU medidos, custo mensal de hospedagem, logs/telemetria, entrada/saída de dados pessoais, controle de egress, integração TS/Supabase, upgrade e rollback. Não misturar licenças GPL/AGPL com o app sem análise jurídica.
