# Segurança e privacidade

## Controles existentes

- autenticação Supabase validada no servidor;
- autorização administrativa por perfil e e-mails configurados;
- sessão curta adicional para operações administrativas sensíveis;
- verificação de mesma origem em mutações;
- limites de corpo e rate limit persistido;
- RLS e funções SQL restritas ao `service_role`;
- CSP aplicada pelo Next.js;
- credenciais somente em variáveis de ambiente;
- confirmação de pagamento no provedor antes de liberar benefícios;
- auditoria de alterações financeiras e administrativas;
- backups criptografados e verificados na AWS;
- mídia privada entregue por URLs assinadas com prazo;
- consentimento biométrico e token temporário para resultados faciais.

## Reconhecimento facial

A selfie é recebida somente durante a busca, limitada a 10 MB e validada para conter um rosto nítido. O sistema exige consentimento explícito, não inclui a selfie no álbum e assina a lista de mídias encontradas. O token expira em 15 minutos e é vinculado ao usuário e à trilha.

## Segredos

Nunca inserir segredos em arquivos versionados, mensagens de erro, logs do navegador ou comentários. A senha administrativa não deve ser documentada. Alterações futuras devem usar o mecanismo de sessão sensível, não comparar uma senha no código do cliente.

## Checklist de revisão

1. Execute `npm audit` e `npm run security:check`.
2. Confirme que nenhuma variável secreta usa prefixo `NEXT_PUBLIC_`.
3. Revise novas rotas para autenticação, autorização, origem, limites e auditoria.
4. Revise uploads por tipo real, tamanho, destino e chave gerada pelo servidor.
5. Teste acesso negado com usuário comum e sem sessão.
6. Verifique cabeçalhos de segurança e URLs assinadas expiradas.
7. Valide restauração do backup, não apenas sua criação.

## Incidentes

Em caso de suspeita de vazamento, revogue o segredo no provedor, atualize o ambiente, refaça o deploy e registre o período afetado. O Git não deve ser usado como cofre de segredos.
