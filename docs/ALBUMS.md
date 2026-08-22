# Álbuns, AWS e reconhecimento facial

## Armazenamento

Originais e versões de exibição ficam no S3. O Supabase guarda metadados como trilha, chave AWS, URL de referência, tipo MIME e identificadores do Rekognition.

## Classificação de privacidade

- paisagem sem rosto: pública para compradores da trilha;
- grupo com seis ou mais rostos: público para compradores;
- uma a cinco pessoas: protegido;
- vídeo ainda em análise: protegido;
- vídeo analisado segue a mesma regra de quantidade de pessoas.

“Público” neste documento significa visível para um cliente autorizado ao álbum, não disponível anonimamente na internet.

## Busca facial

1. O cliente precisa ter reserva paga ou ser administrador.
2. A interface solicita consentimento explícito.
3. A selfie é validada e enviada ao Rekognition.
4. A busca começa com limiar alto e usa uma segunda tentativa controlada.
5. A API retorna URLs assinadas e um token de acesso de 15 minutos.
6. Downloads em lote aceitam mídias protegidas somente quando o token contém aqueles IDs.

## Downloads

O original é preservado. O ZIP síncrono é limitado a 60 itens e 180 MB para proteger a memória da função. Vídeos grandes devem ser baixados individualmente; exportações maiores devem ser implementadas como tarefa assíncrona que grava o arquivo final no S3.

## Importação do Google Fotos

A integração lista somente os álbuns selecionados pelo administrador. A transferência é processada em fila e não importa automaticamente a biblioteca pessoal inteira. Consulte [GOOGLE_PHOTOS_IMPORT.md](GOOGLE_PHOTOS_IMPORT.md).
