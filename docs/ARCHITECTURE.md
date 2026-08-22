# Arquitetura e fluxos

## Limites de confiança

O navegador nunca recebe chave de serviço do Supabase, segredo da InfinitePay, credencial AWS ou segredo de assinatura. O cliente envia uma intenção; um Route Handler autentica, valida, consulta o banco e chama o provedor externo.

```text
Navegador
  -> Next.js (páginas e APIs)
      -> Supabase Auth/PostgreSQL
      -> InfinitePay
      -> AWS S3/Rekognition/SQS
      -> Gmail e WhatsApp
```

## Compra de trilha

1. A agenda consulta disponibilidade no servidor.
2. O carrinho mantém trilhas e participantes no navegador.
3. O checkout autentica o e-mail e resolve o cliente correspondente.
4. A API cria e bloqueia o lote de reservas de forma transacional.
5. Benefícios escolhidos são calculados no servidor.
6. Se existir valor restante, a API cria o checkout InfinitePay.
7. O retorno e o webhook são reconfirmados na API oficial antes de marcar como pago.
8. Pontos, e-mails e notificações são aplicados de forma idempotente.

## Cadastro e contratos

O cadastro valida os dados no servidor, vincula a identidade Supabase, armazena documentos leves no banco e arquivos assinados na AWS. Convites de assinatura possuem token com hash e prazo. PDFs são gerados no servidor e entregues somente após autorização.

## Álbum

O administrador envia ou importa mídia. Os originais ficam na AWS e o banco guarda chaves, URLs e identificadores faciais. Paisagens e grupos grandes podem ser listados; retratos e grupos pequenos dependem de reconhecimento facial autorizado. Consulte [ALBUMS.md](ALBUMS.md).

## Dados históricos

Migrations e tabelas antigas da Asaas permanecem como histórico. O runtime final usa somente InfinitePay. Apagar estruturas antigas sem uma migração de arquivamento quebraria auditoria, restauração e relatórios anteriores.
