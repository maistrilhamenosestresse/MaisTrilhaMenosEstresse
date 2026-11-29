# G0 — triagem das 111 mídias locais (2026-10-14)

O `security:check` lista 111 arquivos binários em `src/` ou `public/`, excluindo os seis editoriais já aprovados e `public/models`. Nenhum arquivo foi excluído, movido ou publicado nesta revisão. A soma aproximada é 173 MiB. Extensões: 88 PNG, 17 WebP, 3 JPEG, 2 JPG e 1 MP4.

| Conjunto | Quantidade | Risco e ação |
| --- | ---: | --- |
| `src/app/jogo2d` | 20 | Pranchas originais geradas para o jogo; verificar proveniência, licença e se precisam constar no pacote de produção. Não há motivo comprovado para exclusão. |
| `public/game2d/optimized`, `public/game2d/backgrounds`, `public/game/sprites`, `public/game/generated` | 53 | Assets de jogo; exposição pública intencional provável. Confirmar atribuição/licença e tamanho antes de aprovar no verificador. |
| `public/assets/imagejogo` e demais assets editoriais | restante | Revisar origem e direitos de uso; nomes não comprovam autorização. |
| `public/assets/Figurinhas-Ia` | 7 | Figurinhas da IVa; verificar autorização de imagem, conteúdo e tamanho. A presença no repositório não prova política de remoção de figurinhas dos membros. |
| `public/assets/FOTO-DA-EQUIPE` | 4 | Fotos identificáveis e vídeo; risco elevado de privacidade/consentimento e exposição pública. Exigem aprovação individual documentada. |

Não adicionar uma permissão global de binários ao `security:check`: isso ocultaria uploads acidentais. A correção apropriada é um manifesto de aprovação por arquivo (hash, finalidade, titularidade, consentimento, revisor), mais bloqueio explícito para mídia pessoal não aprovada. Até essa revisão, o check continua vermelho por desenho.

## Inventário verificável

`docs/iva/MEDIA_INVENTORY.json` registra os 111 caminhos, tamanhos, hashes SHA-256, classificação e evidência da regra aplicada. Resumo atual: 70 assets do jogo em `public`, 20 pranchas-fonte do jogo, 10 assets editoriais pendentes, 7 figurinhas pendentes de consentimento e 4 mídias de equipe bloqueadas para revisão de privacidade. A classificação por diretório não concede licença: cada titularidade/consentimento ainda precisa de evidência e revisor. Arquivo novo sem regra é falha, não aprovação implícita.

## Limite de remoção de figurinhas

O endpoint instalado `.tmp/wa-akg/src/app/api/messages/[sessionId]/[jid]/[messageId]/route.ts` envia `delete: { fromMe: true, participant: undefined }`. Isso cobre mensagens próprias; não valida exclusão de figurinha enviada por participante. A política `iva/group-stickers.ts` só registra e avisa, desligada por padrão. Não afirmar “bloqueio de figurinhas” em produção sem teste autorizado no grupo de ensaio e suporte explícito da API.
