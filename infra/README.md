# Infraestrutura auxiliar

Esta pasta contém o worker da importação assíncrona do Google Fotos. O painel cria um trabalho, a fila distribui os lotes e o worker transfere originais para o S3 sem depender da duração de uma requisição da Vercel.

O provisionamento é feito por `npm run google-photos:setup-worker`. Credenciais OAuth e segredos nunca devem ser adicionados à pasta.
