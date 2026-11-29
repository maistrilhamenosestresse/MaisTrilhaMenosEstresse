# Relatório de validação da integração IVa

## Escopo validado localmente

- Webhook: assinatura do corpo exato, rejeição sem assinatura, chave estável e replay antes dos efeitos.
- Jornada privada: identidade verificada → seleção de um agente → consulta determinística → resposta → outbox com chave estável.
- Fila/outbox: duplicata, rejeição conhecida, timeout após possível aceite como `uncertain`, lease expirado e reconciliação manual sem reenvio.
- Memória: consentimento explícito, categorias separadas, isolamento entre clientes, correção/exclusão e bloqueio em grupo.
- Comercial: agenda, preço e vagas vêm das consultas do projeto; interesse exige identidade; checkout aponta ao site oficial; pós-venda/fidelidade consultam somente o próprio cadastro.
- Pagamento: o processador só altera estado após evento de provedor já validado; duplicata é tratada pelas RPCs idempotentes. Nenhum teste simulado é apresentado como pagamento real.
- Grupo: testes de política de figurinhas, identidade administrativa, moderação, gamificação e roteamento. A exclusão de figurinha de terceiros não é capacidade comprovada.
- Marketing/mídia: contratos simulados do Graph/Postiz/ComfyUI, rascunho e aprovação independente. Nenhuma publicação ou campanha ocorreu.
- Voz: contrato Ogg/Opus, endpoint local/HTTPS e fallback Chatterbox → Kokoro.

## Falhas e recuperação

O teste local cobre falha de rede, duplicata, lease inválido e reinício lógico do worker. Se o WA-AKG puder ter aceitado uma mensagem antes do timeout, a saída vira `uncertain` e aguarda revisão: o sistema não promete exatamente uma entrega. Jobs audiovisuais usam fila separada e falham para revisão quando o estado externo não é confirmável.

## O que não foi validado como integração real

- Grupo WhatsApp isolado e dois aparelhos/sessões reais.
- Confirmação de entrega ponta a ponta emitida por uma sessão WA-AKG real.
- Supabase completo de homologação com RLS e todas as tabelas de produção.
- Pagamento sandbox confirmado pelo provedor.
- APIs reais Instagram/Postiz, servidor Chatterbox e GPU ComfyUI/Wan 2.2.
- Qualidade/naturalidade PT-BR por painel humano.

Esses itens permanecem bloqueios de ativação, não falhas escondidas nem funcionalidades declaradas como prontas.

## Preparação de homologação

O comando `iva:homolog:test` executa regressões dos contratos de fila, memória, agentes, grupos, figurinhas, moderação, gamificação e recibos. Ele não acessa serviços externos e, portanto, seu resultado deve ser marcado como `contract_simulation`. A promoção para `external_homologation` exige as evidências por jornada descritas em `HOMOLOGATION_CHECKLIST.md`.

O `security:check` agora separa os 111 arquivos: 90 assets do jogo/fonte, 10 editoriais, 7 figurinhas e 4 mídias pessoais. Assets e pendências documentais são avisos; as quatro mídias com pessoas identificáveis continuam falha até revisão de consentimento. Arquivos sem regra também falham. O inventário contém caminho, tamanho e SHA-256; nenhum arquivo foi apagado.

## Ensaio operacional local

- WA-AKG real respondeu HTTP 200, sessão `CONNECTED`, instância ativa e webhook apontando para `127.0.0.1:3100/api/webhooks/wa-akg`.
- O teste nativo assinado do webhook retornou HTTP 200.
- Uma mensagem técnica foi aceita pelo WhatsApp administrativo e retornou ID de provedor. Não houve resposta humana durante a janela observada; entrada e resposta automática reais ainda não foram comprovadas nesta rodada.
- MCP de memória e MCP comercial concluíram handshake autenticado HTTP 200 usando uma identidade administrativa já verificada.
- Supabase real respondeu às tabelas de memória, comercial, filas, políticas, agendas, reservas e clientes; nenhuma escrita de migration foi feita.
- O worker de conversas está ativo e saudável. A fila persistente falhou por RPC ausente e foi desligada; atendimento direto permanece ativo.
- Kokoro respondeu HTTP 200 na porta 8880. Chatterbox, Instagram, Postiz, ComfyUI e Wan continuam desligados.

Classificação: conectividade e saída são `external_local_operation`; resposta completa a uma mensagem recebida continua pendente de uma mensagem privada enviada pelo administrador.

