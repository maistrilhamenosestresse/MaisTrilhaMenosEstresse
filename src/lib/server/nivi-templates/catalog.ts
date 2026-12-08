// Catálogo dos 55 modelos da Nivi aprovados na Meta (WABA 1293106626347638).
// Mantido igual ao WhatsApp Manager: cada {{n}} do corpo é um item de `params`, na mesma ordem.
// Se um modelo for editado na Meta, atualize aqui e rode `npm test` (catalog.test.ts confere a contagem).

export type AutoSource =
  | "first_name"
  | "agenda_title"
  | "agenda_date"
  | "departure_time"
  | "meeting_point"
  | "requirements"
  | "today";

export type TemplateParam = { key: string; label: string; auto?: AutoSource };

export type NiviTemplate = {
  name: string;
  category: "UTILITY" | "MARKETING";
  group: "reserva" | "pagamento" | "viagem" | "conta" | "atendimento" | "corrida" | "marketing" | "contratos" | "equipe";
  title: string;
  body: string;
  params: TemplateParam[];
  /** Botão de URL com {{1}}: o sistema gera um link de assinatura novo na hora do envio. */
  contractButton?: boolean;
  /** Enviado por outro fluxo do sistema (não aparece no envio manual). */
  external?: string;
  /** Precisa de uma agenda (expedição) para preencher o texto. */
  needsAgenda?: boolean;
};

const name: TemplateParam = { key: "nome", label: "Primeiro nome", auto: "first_name" };
const trip: TemplateParam = { key: "expedicao", label: "Expedição", auto: "agenda_title" };
const tripDate: TemplateParam = { key: "data", label: "Data da saída", auto: "agenda_date" };
const today: TemplateParam = { key: "data_registro", label: "Data", auto: "today" };
const free = (key: string, label: string): TemplateParam => ({ key, label });

const t = (x: NiviTemplate): NiviTemplate => ({
  ...x,
  needsAgenda: x.needsAgenda ?? x.params.some(p => p.auto && p.auto !== "first_name" && p.auto !== "today"),
});

export const NIVI_TEMPLATES: NiviTemplate[] = [
  // Reservas
  t({ name: "nivi_reserva_criada", category: "UTILITY", group: "reserva", title: "Reserva registrada", body: "Olá, {{1}}! Sua solicitação de reserva para {{2}}, com saída em {{3}}, foi registrada. Consulte o status e as próximas etapas no seu perfil.", params: [name, trip, tripDate] }),
  t({ name: "nivi_reserva_pendente", category: "UTILITY", group: "reserva", title: "Pendência na reserva", body: "Olá, {{1}}! Sua reserva para {{2}} possui a seguinte pendência: {{3}}. Consulte seu perfil para verificar como regularizar a solicitação.", params: [name, trip, free("pendencia", "Pendência")] }),
  t({ name: "nivi_reserva_confirmada", category: "UTILITY", group: "reserva", title: "Reserva confirmada", body: "Olá, {{1}}! Sua reserva para {{2}}, com saída em {{3}}, está confirmada. Consulte os detalhes e as orientações no seu perfil do Mais Trilha Menos Estresse.", params: [name, trip, tripDate] }),
  t({ name: "nivi_alteracao_reserva", category: "UTILITY", group: "reserva", title: "Reserva atualizada", body: "Olá, {{1}}! Uma alteração foi registrada na sua reserva para {{2}}: {{3}}. Confira os dados atualizados no seu perfil e fale conosco se houver alguma divergência.", params: [name, trip, free("alteracao", "O que mudou")] }),
  t({ name: "nivi_reserva_cancelada", category: "UTILITY", group: "reserva", title: "Reserva cancelada", body: "Olá, {{1}}! Sua reserva para {{2}} foi cancelada em {{3}}. Consulte os detalhes e as condições aplicáveis no seu perfil.", params: [name, trip, today] }),
  t({ name: "nivi_reserva_expirada", category: "UTILITY", group: "reserva", title: "Reserva expirada", body: "Olá, {{1}}! O prazo de confirmação da sua reserva para {{2}} terminou em {{3}}. A reserva expirou. Consulte seu perfil para verificar a situação.", params: [name, trip, today] }),
  t({ name: "nivi_lista_espera", category: "UTILITY", group: "reserva", title: "Lista de espera", body: "Olá, {{1}}! Sua inscrição na lista de espera para {{2}} foi registrada. Caso haja atualização da sua solicitação, entraremos em contato pelo canal autorizado.", params: [name, trip] }),
  t({ name: "nivi_vaga_disponivel", category: "MARKETING", group: "reserva", title: "Vaga na lista de espera", body: "Olá, {{1}}! Há uma vaga disponível para a expedição {{2}}, na qual você solicitou inclusão na lista de espera. O prazo para consultar sua solicitação é {{3}}. Verifique seu perfil.", params: [name, trip, free("prazo", "Prazo (ex.: 10/01 às 18h)")] }),

  // Pagamentos
  t({ name: "nivi_link_pagamento", category: "UTILITY", group: "pagamento", title: "Acesso ao pagamento", body: "Olá, {{1}}! O pagamento solicitado para sua reserva de {{2}}, no valor de {{3}}, está disponível para consulta no seu perfil. Confira os dados antes de pagar.", params: [name, trip, free("valor", "Valor (ex.: R$ 250,00)")] }),
  t({ name: "nivi_pagamento_confirmado", category: "UTILITY", group: "pagamento", title: "Pagamento confirmado", body: "Olá, {{1}}! Recebemos o pagamento de {{2}} referente à sua reserva para {{3}}. A confirmação foi registrada no seu perfil do Mais Trilha Menos Estresse.", params: [name, free("valor", "Valor pago"), trip] }),
  t({ name: "nivi_comprovante_compra", category: "UTILITY", group: "pagamento", title: "Comprovante disponível", body: "Olá, {{1}}! O comprovante da sua compra referente a {{2}} está disponível no seu perfil. Acesse sua conta para consultar o registro da transação.", params: [name, trip] }),
  t({ name: "nivi_cobranca_cancelada", category: "UTILITY", group: "pagamento", title: "Cobrança cancelada", body: "Olá, {{1}}! A cobrança referente a {{2}}, no valor de {{3}}, foi cancelada. Não utilize o link anterior. Consulte seu perfil para verificar a situação atual.", params: [name, free("referencia", "Referência da cobrança"), free("valor", "Valor")] }),
  t({ name: "nivi_parcelamento_criado", category: "UTILITY", group: "pagamento", title: "Parcelamento registrado", body: "Olá, {{1}}! Seu plano referente a {{2}} foi registrado com {{3}} parcelas. A primeira vence em {{4}}. Consulte os valores e as datas no seu perfil.", params: [name, free("plano", "Plano"), free("parcelas", "Nº de parcelas"), free("primeiro_vencimento", "1º vencimento")] }),
  t({ name: "nivi_parcela_paga", category: "UTILITY", group: "pagamento", title: "Parcela recebida", body: "Olá, {{1}}! Recebemos o pagamento da parcela {{2}} do seu plano referente a {{3}}, no valor de {{4}}. Consulte o extrato atualizado em seu perfil.", params: [name, free("parcela", "Parcela (ex.: 2/5)"), free("plano", "Plano"), free("valor", "Valor")] }),
  t({ name: "nivi_quitacao_confirmada", category: "UTILITY", group: "pagamento", title: "Quitação confirmada", body: "Olá, {{1}}! Seu plano de pagamento referente a {{2}} foi quitado integralmente. Não há parcelas em aberto nesse plano. Consulte o registro no seu perfil.", params: [name, free("plano", "Plano")] }),
  t({ name: "nivi_reembolso_solicitado", category: "UTILITY", group: "pagamento", title: "Solicitação de reembolso", body: "Olá, {{1}}! Recebemos sua solicitação de reembolso referente a {{2}}, registrada em {{3}}. Consulte o andamento no seu perfil ou fale com a equipe.", params: [name, trip, today] }),
  t({ name: "nivi_reembolso_concluido", category: "UTILITY", group: "pagamento", title: "Reembolso concluído", body: "Olá, {{1}}! O reembolso de {{2}}, referente à reserva para {{3}}, foi processado. Consulte os detalhes em seu perfil. O prazo de crédito depende do meio de pagamento utilizado.", params: [name, free("valor", "Valor reembolsado"), trip] }),
  t({ name: "nivi_aviso_vencimento", category: "MARKETING", group: "pagamento", title: "Lembrete de vencimento", body: "Olá, {{1}}! … Viagem: {{2}} Vencimento: {{3}} Valor: {{4}}", params: [name, free("viagem", "Viagem"), free("vencimento", "Vencimento"), free("valor", "Valor")], external: "Pagamentos recorrentes (lembrete automático de parcela)" }),
  t({ name: "nivi_aviso_atraso", category: "UTILITY", group: "pagamento", title: "Parcela em atraso", body: "Olá, {{1}}! … Viagem: {{2}} Vencimento: {{3}} Valor: {{4}}", params: [name, free("viagem", "Viagem"), free("vencimento", "Vencimento"), free("valor", "Valor")], external: "Pagamentos recorrentes (aviso automático de atraso)" }),

  // Viagem
  t({ name: "nivi_viagem_confirmada", category: "UTILITY", group: "viagem", title: "Viagem confirmada", body: "Olá, {{1}}! A realização da expedição que você contratou para {{2}}, com saída em {{3}}, está confirmada. Consulte as orientações e os detalhes da sua reserva.", params: [name, trip, tripDate] }),
  t({ name: "nivi_checklist_aventura", category: "UTILITY", group: "viagem", title: "Preparação para a viagem", body: "Olá, {{1}}! Para a sua expedição contratada de {{2}}, confira as orientações de preparação: {{3}}. Leve seus documentos e observe as instruções da equipe.", params: [name, trip, { key: "orientacoes", label: "Orientações", auto: "requirements" }] }),
  t({ name: "nivi_instrucoes_embarque", category: "UTILITY", group: "viagem", title: "Instruções de embarque", body: "Olá, {{1}}! Aqui é a Nivi. Sua expedição para {{2}} tem embarque em {{3}}, às {{4}}, no local {{5}}. Chegue com antecedência e leve documento de identificação. Consulte as orientações completas no seu perfil.", params: [name, trip, tripDate, { key: "horario", label: "Horário", auto: "departure_time" }, { key: "local", label: "Local de embarque", auto: "meeting_point" }] }),
  t({ name: "nivi_lembrete_embarque", category: "UTILITY", group: "viagem", title: "Lembrete de embarque", body: "Olá, {{1}}! Sua viagem contratada para {{2}} está próxima. O embarque está previsto para {{3}}, às {{4}}, em {{5}}. Confira os dados no seu perfil antes de sair.", params: [name, trip, tripDate, { key: "horario", label: "Horário", auto: "departure_time" }, { key: "local", label: "Local de embarque", auto: "meeting_point" }] }),
  t({ name: "nivi_alteracao_horario", category: "UTILITY", group: "viagem", title: "Alteração de horário", body: "Olá, {{1}}! O horário de embarque da sua reserva para {{2}}, no dia {{3}}, foi atualizado para {{4}}. Confira os detalhes antes da viagem. Em caso de dúvida, responda a esta mensagem.", params: [name, trip, tripDate, { key: "horario", label: "Novo horário", auto: "departure_time" }] }),
  t({ name: "nivi_alteracao_roteiro", category: "UTILITY", group: "viagem", title: "Alteração no roteiro", body: "Olá, {{1}}! O roteiro da sua expedição para {{2}} foi atualizado. A mudança é: {{3}}. Consulte as instruções da equipe antes da viagem.", params: [name, trip, free("mudanca", "Mudança no roteiro")] }),
  t({ name: "nivi_alerta_climatico", category: "UTILITY", group: "viagem", title: "Alerta de segurança", body: "Olá, {{1}}! Há um alerta de segurança referente à sua expedição para {{2}}: {{3}}. Siga as orientações oficiais da equipe. Se estiver em risco imediato, procure ajuda de emergência.", params: [name, trip, free("alerta", "Alerta")] }),
  t({ name: "nivi_viagem_cancelada", category: "UTILITY", group: "viagem", title: "Cancelamento de viagem", body: "Olá, {{1}}! Informamos que a expedição contratada para {{2}}, prevista para {{3}}, foi cancelada. Consulte os próximos passos da sua reserva no perfil. Nossa equipe está à disposição para esclarecer dúvidas.", params: [name, trip, tripDate] }),
  t({ name: "nivi_retorno_viagem", category: "UTILITY", group: "viagem", title: "Orientações de retorno", body: "Olá, {{1}}! O retorno da sua expedição de {{2}} está previsto para {{3}}, às {{4}}, com ponto de encontro em {{5}}. Confira as orientações da equipe antes da saída.", params: [name, trip, free("data_retorno", "Data do retorno"), free("hora_retorno", "Hora do retorno"), free("local_retorno", "Ponto de encontro")] }),
  t({ name: "nivi_agradecimento_viagem", category: "UTILITY", group: "viagem", title: "Expedição concluída", body: "Olá, {{1}}! A expedição de {{2}}, da qual você participou em {{3}}, foi concluída. Obrigada pela participação. Seu registro de viagem está disponível no perfil.", params: [name, trip, tripDate] }),
  t({ name: "nivi_avaliacao_experiencia", category: "UTILITY", group: "viagem", title: "Avalie sua experiência", body: "Olá, {{1}}! Gostaríamos de receber sua avaliação sobre a expedição {{2}}, realizada em {{3}}. Seu feedback ajuda a equipe a aprimorar o serviço que você recebeu.", params: [name, trip, tripDate] }),
  t({ name: "nivi_album_disponivel", category: "UTILITY", group: "viagem", title: "Álbum da sua viagem", body: "Olá, {{1}}! O álbum de fotos da expedição {{2}}, da qual você participou em {{3}}, está disponível. Acesse seu perfil para consultar as imagens da viagem.", params: [name, trip, tripDate] }),

  // Conta e contratos
  t({ name: "nivi_boas_vindas", category: "UTILITY", group: "conta", title: "Cadastro concluído", body: "Olá, {{1}}! Aqui é a Nivi. Seu cadastro no Mais Trilha Menos Estresse foi concluído. Você pode acessar seu perfil para consultar seus dados e documentos.", params: [name] }),
  t({ name: "nivi_cadastro_pendente", category: "UTILITY", group: "conta", title: "Cadastro pendente", body: "Olá, {{1}}! Seu cadastro iniciado no Mais Trilha Menos Estresse ainda está incompleto. Acesse o site para concluir os dados necessários à sua solicitação.", params: [name] }),
  t({ name: "nivi_atualizacao_cadastral", category: "UTILITY", group: "conta", title: "Cadastro atualizado", body: "Olá, {{1}}! A atualização dos seus dados cadastrais no Mais Trilha Menos Estresse foi registrada. Confira seu perfil e fale conosco se não reconhecer a alteração.", params: [name] }),
  t({ name: "nivi_recuperacao_acesso", category: "UTILITY", group: "conta", title: "Recuperação de acesso", body: "Olá, {{1}}! Recebemos uma solicitação de recuperação de acesso à sua conta do Mais Trilha Menos Estresse. Abra a página de login para continuar com segurança. Se não solicitou, ignore este aviso.", params: [name] }),
  t({ name: "nivi_renovacao_contratos", category: "UTILITY", group: "contratos", title: "Atualização dos contratos", body: "Olá, {{1}}! Seus termos e contratos foram atualizados e precisam de uma nova assinatura eletrônica. (botão: Ler e assinar termos)", params: [name], contractButton: true }),
  t({ name: "nivi_lembrete_assinatura", category: "UTILITY", group: "contratos", title: "Assinatura pendente", body: "Olá, {{1}}! Aqui é a Nivi. A atualização dos seus contratos do Mais Trilha Menos Estresse ainda aguarda assinatura. Acesse seu link individual para revisar e assinar os documentos.", params: [name], contractButton: true }),
  t({ name: "nivi_explicacao_termos", category: "MARKETING", group: "contratos", title: "Explicação dos termos", body: "Oi de novo! Sou eu, a Nivi 🧡 Voltei rapidinho pra te explicar melhor aquela atualização dos termos que te mandei… As regras das viagens, o seguro e o cancelamento continuam exatamente iguais. A novidade é que agora você escolhe se quer receber nossas promoções e novidades… Confirmação de reserva, pagamentos, embarque e promoções, agora eu vou conseguir te ajudar com tudo isso aqui também.", params: [] }),
  t({ name: "nivi_confirmacao_contratos", category: "UTILITY", group: "contratos", title: "Assinatura confirmada", body: "Olá, {{1}}! Sua assinatura eletrônica dos contratos foi registrada com sucesso. (botão: Baixar contratos)", params: [name], external: "Enviado automaticamente quando o cliente assina os contratos" }),

  // Atendimento
  t({ name: "nivi_atendimento_aberto", category: "UTILITY", group: "atendimento", title: "Atendimento registrado", body: "Olá, {{1}}! Sua solicitação de atendimento ao Mais Trilha Menos Estresse foi registrada sob o protocolo {{2}}. A equipe verificará seu caso e enviará uma atualização por este canal.", params: [name, free("protocolo", "Protocolo")] }),
  t({ name: "nivi_retorno_atendimento", category: "UTILITY", group: "atendimento", title: "Atualização de atendimento", body: "Olá, {{1}}! Temos uma atualização sobre o atendimento de protocolo {{2}}: {{3}}. Responda a esta mensagem se precisar de esclarecimentos sobre a solicitação.", params: [name, free("protocolo", "Protocolo"), free("atualizacao", "Atualização")] }),
  t({ name: "nivi_atendimento_encerrado", category: "UTILITY", group: "atendimento", title: "Atendimento concluído", body: "Olá, {{1}}! Seu atendimento de protocolo {{2}} foi concluído. Caso ainda tenha alguma dúvida sobre essa solicitação, responda a esta mensagem.", params: [name, free("protocolo", "Protocolo")] }),
  t({ name: "nivi_avaliacao_atendimento", category: "UTILITY", group: "atendimento", title: "Avaliação de atendimento", body: "Olá, {{1}}! Seu atendimento de protocolo {{2}} foi encerrado. Se desejar, responda com uma nota de 1 a 5 sobre o atendimento que recebeu.", params: [name, free("protocolo", "Protocolo")] }),
  t({ name: "nivi_privacidade_solicitacao", category: "UTILITY", group: "atendimento", title: "Solicitação de privacidade", body: "Olá, {{1}}! Sua solicitação relacionada à privacidade foi registrada sob o protocolo {{2}}. A equipe responsável entrará em contato sobre o andamento. Não envie documentos pessoais por esta conversa.", params: [name, free("protocolo", "Protocolo")] }),

  // Corrida
  t({ name: "nivi_corrida_inscricao", category: "UTILITY", group: "corrida", title: "Inscrição na Corrida", body: "Olá, {{1}}! Sua inscrição na Corrida Mais Trilha foi confirmada. Consulte sua participação, as regras e o ranking pelo portal da competição.", params: [name] }),
  t({ name: "nivi_corrida_resultado", category: "UTILITY", group: "corrida", title: "Resultado da Corrida", body: "Olá, {{1}}! O resultado da edição {{2}} da Corrida Mais Trilha foi publicado. Sua classificação é {{3}}. Consulte o resultado oficial no portal.", params: [name, free("edicao", "Edição"), free("classificacao", "Classificação")] }),
  t({ name: "nivi_premio_conquistado", category: "MARKETING", group: "corrida", title: "Prêmio registrado", body: "Olá, {{1}}! O prêmio conquistado por sua participação em {{2}} foi registrado: {{3}}. Consulte as condições e o prazo para utilização no portal da competição.", params: [name, free("competicao", "Competição"), free("premio", "Prêmio")] }),

  // Marketing (só para quem autorizou ofertas no WhatsApp)
  t({ name: "nivi_pontos_creditados", category: "MARKETING", group: "marketing", title: "Pontos creditados", body: "Olá, {{1}}! Foram creditados {{2}} pontos na sua conta, referentes a {{3}}. Consulte seu saldo e histórico no perfil do Mais Trilha Menos Estresse.", params: [name, free("pontos", "Pontos"), free("referencia", "Referente a")] }),
  t({ name: "nivi_nova_aventura", category: "MARKETING", group: "marketing", title: "Nova aventura na agenda", body: "Olá, {{1}}! Temos uma nova expedição para {{2}}, com saída prevista em {{3}}. Confira o roteiro e as condições no site do Mais Trilha Menos Estresse. Para deixar de receber novidades, responda SAIR.", params: [name, trip, tripDate] }),
  t({ name: "nivi_ultimas_vagas", category: "MARKETING", group: "marketing", title: "Últimas vagas", body: "Olá, {{1}}! Restam {{2}} vagas para a nossa expedição de {{3}}, com saída em {{4}}. Consulte a disponibilidade atual no site. Para não receber ofertas, responda SAIR.", params: [name, free("vagas", "Vagas restantes"), trip, tripDate] }),
  t({ name: "nivi_oferta_especial", category: "MARKETING", group: "marketing", title: "Oferta especial", body: "Olá, {{1}}! Temos uma oferta para {{2}}: {{3}}. Confira as condições e a validade no site antes de reservar. Para não receber ofertas, responda SAIR.", params: [name, trip, free("oferta", "Oferta")] }),
  t({ name: "nivi_recuperacao_carrinho", category: "MARKETING", group: "marketing", title: "Carrinho esquecido", body: "Olá, {{1}}! Você deixou uma aventura no carrinho: {{2}}. Se ainda tiver interesse, consulte a disponibilidade e finalize sua compra no site. Para não receber ofertas, responda SAIR.", params: [name, trip] }),
  t({ name: "nivi_reativacao_cliente", category: "MARKETING", group: "marketing", title: "Novas aventuras", body: "Olá, {{1}}! Aqui é a Nivi. A agenda do Mais Trilha Menos Estresse tem novas experiências na natureza. Confira os destinos se quiser voltar a viajar com a gente. Para não receber novidades, responda SAIR.", params: [name] }),
  t({ name: "nivi_convite_grupo", category: "MARKETING", group: "marketing", title: "Convite para o grupo", body: "Olá, {{1}}! Aqui é a Nivi. Quer conhecer pessoas que amam natureza e acompanhar as próximas aventuras do Mais Trilha Menos Estresse? Responda QUERO ENTRAR para receber o convite do grupo. Se não quiser mais receber novidades, responda SAIR.", params: [name] }),
  t({ name: "nivi_aniversario", category: "MARKETING", group: "marketing", title: "Feliz aniversário", body: "Olá, {{1}}! A Nivi e toda a equipe Mais Trilha Menos Estresse desejam um feliz aniversário, cheio de boas histórias, natureza e novas aventuras! 🧡 Se não quiser receber novidades, responda SAIR.", params: [name] }),

  // Equipe
  t({ name: "nivi_guia_pagamento_confirmado", category: "UTILITY", group: "equipe", title: "Pagamento (aviso ao guia)", body: "Olá, {{1}}! Foi confirmado um pagamento referente à expedição {{2}}, sob sua responsabilidade como guia. Consulte os dados autorizados no painel administrativo.", params: [name, trip] }),
];

export const NIVI_TEMPLATE_MAP = new Map(NIVI_TEMPLATES.map(x => [x.name, x]));

export function getNiviTemplate(name: unknown) {
  return typeof name === "string" ? NIVI_TEMPLATE_MAP.get(name) : undefined;
}

/** Texto aceito pela Meta num parâmetro: sem quebras de linha/tab, sem 4+ espaços seguidos, não vazio. */
export function cleanParam(value: unknown, max = 200) {
  return String(value ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {2,}/g, " ").trim().slice(0, max);
}

export function firstName(fullName: unknown) {
  return cleanParam(String(fullName || "").trim().split(/\s+/)[0], 60) || "Cliente";
}

export function brDate(value: unknown) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export function brMoney(cents: unknown) {
  const n = Number(cents);
  return Number.isFinite(n) ? (n / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "";
}

export function normalizeRecipient(value: unknown) {
  let phone = String(value || "").replace(/\D/g, "");
  if (phone.length === 10 || phone.length === 11) phone = "55" + phone;
  return /^55[1-9][0-9]{9,10}$/.test(phone) ? phone : null;
}

export type ParamContext = {
  fullName?: string | null;
  agenda?: { title?: string | null; date?: string | null; departure_time?: string | null; meeting_point?: string | null; requirements?: string | null } | null;
  vars?: Record<string, unknown>;
  today?: string;
};

/** Monta os parâmetros do corpo na ordem do modelo. Retorna o primeiro campo faltando, se houver. */
export function resolveParams(template: NiviTemplate, ctx: ParamContext): { values: string[] } | { missing: string } {
  const values: string[] = [];
  for (const p of template.params) {
    const given = ctx.vars?.[p.key];
    let value = cleanParam(given);
    if (!value && p.auto) {
      const a = ctx.agenda || {};
      value = p.auto === "first_name" ? firstName(ctx.fullName)
        : p.auto === "agenda_title" ? cleanParam(a.title, 120)
        : p.auto === "agenda_date" ? brDate(a.date)
        : p.auto === "departure_time" ? cleanParam(String(a.departure_time || "").slice(0, 5))
        : p.auto === "meeting_point" ? cleanParam(a.meeting_point, 150)
        : p.auto === "requirements" ? cleanParam(a.requirements, 500)
        : cleanParam(ctx.today);
    }
    if (!value) return { missing: p.key };
    values.push(value);
  }
  return { values };
}
