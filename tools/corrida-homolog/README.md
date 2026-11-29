# Laboratorio da Corrida e IVa

Instalacao: npm ci --prefix tools/corrida-homolog
Executar: node tools/corrida-homolog/server.mjs
Acessar http://127.0.0.1:3198/

O servidor e exclusivamente local, nao deve ser exposto na internet. A simulacao
usa PGlite (PostgreSQL em memoria), aplica migrations reais, executa os handlers
de cadastro/aceite e redirecionamento, os servicos de indicacao, pontuacao, checkout
e confirmacao de pagamento. A origem do pagamento e simulada; o finalizador SQL
real e aplicado por extracao da migration 202608070001. O adaptador de banco
restringe as operacoes e nao usa Supabase real. Auth, rate limit, contratos,
notificacao externa, email, WhatsApp e InfinitePay sao substituidos por dublês.
A reserva usa a funcao SQL real; nao percorre a interface de checkout inteira.
A simulacao nao testa o webhook HTTP completo nem um pagamento/entrada de grupo real.

O executor filho recebe somente variaveis de sistema necessarias, sem importar
.env do projeto. Nao ha acesso a credenciais ou servicos reais pelo teste.
O botao completo verifica TypeScript e a regressao do projeto. O relatorio JSON
local nao contem dados reais. Nao publicar sem verificar ambiente externo,
build e uma homologacao real em ambiente separado de producao.