# Avaliação de voz PT-BR

O adaptador experimental solicita áudio Opus/Ogg ao Chatterbox e valida o cabeçalho `OggS`. Em erro, timeout, formato inválido ou flag desligada, mantém Kokoro como fallback. Isso valida o contrato de transporte, não a naturalidade da voz.

## Ensaio controlado

Usar o mesmo conjunto de 20 frases em PT-BR, incluindo nomes de trilhas, valores, datas, siglas e perguntas naturais. Medir tempo até o primeiro resultado, duração total, bytes e taxa de falha. Cinco avaliadores devem pontuar naturalidade, clareza, sotaque, ritmo e adequação emocional sem saber qual motor gerou cada áudio.

Aceite sugerido: Opus reproduzível no WhatsApp de teste; zero vazamento de chave; fallback em indisponibilidade; latência dentro do orçamento definido pela equipe; resultado humano não inferior ao Kokoro. A troca de voz exige aprovação explícita.

## Infraestrutura

Kokoro e Chatterbox devem rodar fora do processo web. GPU, VRAM, RAM e concorrência não são fixadas neste documento porque dependem do modelo/wrapper/hardware escolhidos; devem ser medidas no servidor candidato. Em Vercel, `localhost` não alcança o serviço instalado no Windows. Produção exige endpoint HTTPS autenticado, limites de tamanho, timeout, monitoramento e capacidade testada.

