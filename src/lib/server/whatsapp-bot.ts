import "server-only";
import { createHash, randomInt } from "node:crypto";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { generateWhatsAppAiReply } from "@/lib/server/whatsapp-ai";
import { classifyIvaIntent } from "@/lib/server/iva/library";
import { requiredIvaAdminPermission, type IvaAdminRole } from "@/lib/server/iva/admin-identity";
import { agendaAvailability, findAgendaCandidates, formatAgendaChoices, listPastAgendas } from "@/lib/server/iva/tools/agendas";
import { commandForMenuAction, createIvaMenu, renderIvaMenu, resolveIvaMenuChoice } from "./iva/dialog-menu";
import { resolvePendingInput } from "./iva/pending-input";
import { hasPersistentWhatsAppAdminSession } from "./iva/whatsapp-admin-session";
import { handleAdminEmailCommand, parseAdminEmailCommand } from "./iva/admin-email-auth";

type Context = { actorId: string; actorName: string; channel: string; text: string; isAdmin: boolean; adminIdentityVerified?: boolean; adminRole?: IvaAdminRole; siteUrl: string; assistantGuidance?: string; memory?: Record<string, unknown> };
type BotResponse = { text: string; private: boolean; menu?: boolean; close?: boolean; memory?: Record<string, unknown> };
type Client = { id: string; full_name: string; pontos: number | null; experiencia: number | null; cashback_saldo: number | null; membro_vip: boolean | null };
const phone = (jid: string) => {
  const value = jid.replace(/\D/g, "");
  const e164 = value.startsWith("55") ? value : `55${value}`;
  // Alguns JIDs brasileiros ainda chegam sem o nono dígito do celular.
  return e164.length === 12 && e164.startsWith("55") ? `${e164.slice(0, 4)}9${e164.slice(4)}` : e164;
};
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const menu = `🌿 *Oi! Que bom falar com você.*\n\nSou a assistente da *Mais Trilha Menos Estresse*. Posso ajudar com sua conta, reservas e indicações.\n\n*Escolha uma opção:*\n1. 🔐 Vincular meu acesso\n2. 👤 Meu perfil\n3. 💰 Meu saldo\n4. 🏆 Meu ranking\n5. 🤝 Meu link de indicação\n6. 🥾 Minhas trilhas\n7. 🗺️ Encontrar uma trilha\n\nVocê pode tocar em uma opção ou escrever do seu jeito, por exemplo: *quero ver meu saldo*.`;
const privateData = /^(perfil|saldo|ranking|link|minhas trilhas|minhas reservas|comprar|compra)$/;
const normalize = (value: string) => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const needsOfficialTrailData = (value: string) => /\b(trilhas?|agenda|cachoeiras?|vagas?|preco|valor|quanto|distancia|localizacao|embarque|comprar|reservar|checkout|no sistema)\b/.test(normalize(value));
const safeOfficialDataFallback = "Não consegui consultar os dados oficiais da agenda agora. Para não te passar informação incorreta, prefiro confirmar no sistema. Tente novamente em instantes ou consulte a agenda oficial no site.";
export async function isIvaAdminAuthenticated(actorId: string, permission?: "operations" | "finance" | "support" | "campaigns" | "discounts") {
  return hasPersistentWhatsAppAdminSession(actorId, permission);
}

function searchTerms(value: string) {
  const stopWords = new Set("lista van passageiros passageiro pessoas participantes quem que foi foram estiveram vao irão estão estao na no em trilha trilhas expedicao da do de das dos para quero queria preciso manda mande envie enviar me mostrar mostra puxa buscar busque obter saber qual os as uma um com seguro embarque relatorio financeiro receita lucro prejuizo".split(/\s+/));
  return [...new Set(normalize(value).split(" ").filter((term) => term.length >= 3 && !stopWords.has(term)))];
}

function resolveCommand(text: string) {
  const withoutPrefix = text.trim().replace(/^\/+/, "").replace(/^(?:ia\s*)?(?:(?:mais\s*trilha)|nivi|iva|assiste|assistente|assistant)?\s*[,.:;\-–—]*\s*/i, "");
  const natural = normalize(withoutPrefix);
  if (/^(ativar|ative|vincular|conectar)( meu)? (acesso|cadastro)$/.test(natural) || natural === "ativacao") return "ativar";
  if (/^(meu )?perfil$|^(quero|queria|posso) (ver|consultar|saber) (meu|minha) (perfil|conta)$/.test(natural)) return "perfil";
  if (/^(meu )?saldo$|^(qual|quanto|quero|queria|posso) (e|tenho|ver|consultar|saber)? ?(o )?(meu )?(saldo|dinheiro|cashback)$/.test(natural)) return "saldo";
  if (/^(meu )?ranking$|^(quero|queria|posso) (ver|consultar|saber) (meu )?(ranking|rank|posicao|classificacao)$|^(qual|quero|queria|posso) (e|ver|saber)? ?(o )?(meu )?(ranking|rank)$/.test(natural)) return "ranking";
  if (/^(meu )?link( de indicacao)?$|^(quero|queria|posso) (ver|consultar|saber|pegar) (meu )?(link|codigo)( de indicacao)?$|^quero meu link$/.test(natural)) return "link";
  if (/^(minhas )?(trilhas|reservas|inscricoes)$|^(quero|queria|posso) (ver|consultar|saber) minhas? (trilhas|reservas|inscricoes)$/.test(natural)) return "minhas trilhas";
  if (/^(encontrar|quero|queria|ver|consultar|saber) (uma )?trilha/.test(natural)) return "comprar";
  if (/^(menu|opcoes|opcoes do bot|ajuda|comandos)$/.test(natural)) return "menu";
  if (/^(start|inicio|iniciar)$/.test(natural)) return "menu";
  // O WhatsApp costuma enviar o código de ativação sozinho, sem o prefixo
  // “IA confirmar”. Preserve essa forma curta para não devolver o menu.
  if (/^\d{6}$/.test(natural)) return `confirmar ${natural}`;
  if (/^confirmar\s+\d{6}$/.test(natural)) return natural;
  return withoutPrefix.trim();
}

async function linkedClient(actorId: string) {
  const { data: identity } = await createSupabaseAdmin().from("whatsapp_client_identities").select("client_id,verified_at,consented_at").eq("whatsapp_jid", actorId).maybeSingle();
  if (!identity?.verified_at || !identity.consented_at) return null;
  const { data } = await createSupabaseAdmin().from("clients").select("id,full_name,pontos,experiencia,cashback_saldo,membro_vip").eq("id", identity.client_id).maybeSingle();
  return data as Client | null;
}

async function startActivation(actorId: string) {
  const supabase = createSupabaseAdmin(); const normalized = phone(actorId);
  const { data: matches } = await supabase.rpc("find_client_by_phone_suffix", { p_phone: normalized });
  if (!matches || matches.length !== 1) return "🌿 *Vamos vincular seu acesso*\n\nNão encontrei um cadastro confirmado para este número. Isso pode acontecer se o telefone estiver diferente do usado no site.\n\nPara resolver, atualize seu telefone no seu cadastro ou fale com a nossa equipe pelo site. Assim que estiver atualizado, envie *IA ativar* novamente.";
  const code = String(randomInt(100000, 999999));
  await supabase.from("whatsapp_identity_challenges").upsert({ phone_e164: normalized, code_hash: hash(code), expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), created_at: new Date().toISOString() });
  return `Olá, ${matches[0].full_name.split(" ")[0]}! Para proteger seus dados, responda em até 10 minutos: *IA confirmar ${code}*.\n\nAo confirmar, você aceita vincular este WhatsApp ao seu cadastro Mais Trilha.`;
}

async function confirmActivation(actorId: string, code: string) {
  const supabase = createSupabaseAdmin(); const normalized = phone(actorId); const { data: challenge } = await supabase.from("whatsapp_identity_challenges").select("code_hash,expires_at").eq("phone_e164", normalized).maybeSingle();
  if (!challenge || new Date(challenge.expires_at).getTime() < Date.now() || challenge.code_hash !== hash(code)) return "Esse código não é válido ou expirou. Envie *IA ativar* para gerar um novo.";
  const { data: matches } = await supabase.rpc("find_client_by_phone_suffix", { p_phone: normalized }); if (!matches || matches.length !== 1) return "Não consegui validar seu cadastro. Procure a equipe.";
  const { error } = await supabase.from("whatsapp_client_identities").upsert({ client_id: matches[0].id, phone_e164: normalized, whatsapp_jid: actorId, verified_at: new Date().toISOString(), consented_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: "phone_e164" });
  if (error) throw error; await supabase.from("whatsapp_identity_challenges").delete().eq("phone_e164", normalized); return "Pronto! Seu WhatsApp foi vinculado com segurança. 🌿\n\nAgora você pode enviar *IA perfil*, *IA saldo*, *IA ranking* ou *IA link*.";
}

async function referral(clientId: string, siteUrl: string) {
  const supabase = createSupabaseAdmin(); let { data } = await supabase.from("referral_codes").select("code").eq("client_id", clientId).maybeSingle();
  if (!data) { const code = Math.random().toString(36).slice(2, 10).toUpperCase(); const result = await supabase.from("referral_codes").insert({ client_id: clientId, code }).select("code").single(); data = result.data; }
  return `🤝 *Seu link de indicação*\n\n${siteUrl}/r/${data?.code}\n\nCompartilhe com amigos. A recompensa só é liberada após uma compra válida, conforme as regras da campanha.`;
}

async function passengers(search: string, agendaId = "", kind="van") {
  const supabase = createSupabaseAdmin();
  const requested = search.trim();
  let agendaQuery = supabase.from("agendas").select("id,title,date,meeting_point");
  if (agendaId) {
    agendaQuery = agendaQuery.eq("id", agendaId).limit(1);
  } else if (!requested || /^(van|seguro|embarque|proxima|pr[oó]xima)$/i.test(requested)) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    agendaQuery = agendaQuery.gte("date", today).order("date", { ascending: true }).limit(1);
  } else {
    const terms = searchTerms(requested);
    for (const term of terms) agendaQuery = agendaQuery.ilike("title", `%${term.replace(/[(),]/g, " ")}%`);
    agendaQuery = agendaQuery.order("date", { ascending: false }).limit(1);
  }
  // Não filtramos pela data: a lista também pode ser solicitada para uma
  // trilha já realizada (prestação de contas, seguro ou conferência).
  const { data: agendas } = await agendaQuery;
  const agenda = agendas?.[0];
  if (!agenda) return requested ? "Não encontrei essa trilha. Tente mais palavras do nome." : "Não encontrei uma trilha publicada para montar a lista da van.";
  const { data, error } = await supabase.from("reservas").select("status_pagamento,clients!reservas_client_id_fkey(full_name,cpf,phone)").eq("agenda_id", agenda.id).in("status_pagamento", ["pago", "pendente"]);
  if (error) {
    console.error("[whatsapp-bot] failed to load passengers", error.message);
    return "Não consegui carregar a lista dessa trilha agora. Tente novamente em instantes.";
  }
  const paid = (data || []).filter((item: any) => item.status_pagamento === "pago"); const pending = (data || []).filter((item: any) => item.status_pagamento === "pendente");
  const formatPassenger = (item: any, index: number) => { const client = Array.isArray(item.clients) ? item.clients[0] : item.clients; return `${index + 1}. *${client?.full_name || "Participante"}*\nCPF: ${client?.cpf || "não informado"} | Tel: ${client?.phone || "não informado"}`; };
  if(!paid.length&&!pending.length)return `*${agenda.title}* — nenhuma reserva paga ou pendente registrada. Ainda não há passageiros para a lista ${kind==="seguro"?"do seguro":"da van"}.`;
  return `${kind==="seguro"?"🛡️ *LISTA PARA SEGURO":"🚐 *LISTA DE EMBARQUE"} — ${agenda.title}*\n📅 Data: ${new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR")}\n📍 ${agenda.meeting_point || "A confirmar"}\n\n*Confirmados (${paid.length})*\n${paid.map(formatPassenger).join("\n\n") || "Nenhum"}\n\n*Pendentes (${pending.length})*\n${pending.map(formatPassenger).join("\n\n") || "Nenhum"}`;
}

function passengerListSearch(command: string) {
  const extracted = command
    .replace(/^(?:assiste|assistente|assistant)\s+/i, "")
    .replace(/^(?:manda|envia|me manda|me envie|quero|preciso|mostra|me passe|puxa|buscar|busque)\s+/i, "")
    .replace(/^a\s+/i, "")
    .replace(/^lista(?:\s+de)?(?:\s+passageiros)?\s*/i, "")
    .replace(/^(?:pessoas|participantes|passageiros)\s+(?:que\s+)?(?:foram|estiveram|vao|vão|irao|irão|estao|estão)\s+(?:na|no|em)\s+(?:trilha\s+)?/i, "")
    .replace(/^(?:que\s+)?(?:foram|estiveram|vao|vão|irao|irão)\s+(?:na|no|em)\s+(?:trilha\s+)?/i, "")
    .replace(/^d[ao]\s+/i, "")
    .replace(/^(?:passageiros|participantes|quem vai)\s*/i, "")
    .trim();
  return searchTerms(extracted).join(" ");
}

async function clientTrails(clientId: string, siteUrl: string) {
  const { data, error } = await createSupabaseAdmin()
    .from("reservas")
    .select("id,status_pagamento,valor_pago,created_at,agendas(title,date,meeting_point)")
    .eq("client_id", clientId)
    .not("status_pagamento", "in", "(cancelado,estornado,expirado)")
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    console.error("[whatsapp-bot] failed to load client trails", error.message);
    return "Não consegui consultar suas trilhas agora. Tente novamente em instantes.";
  }
  if (!data?.length) return `🥾 *Você ainda não tem trilhas reservadas.*\n\nQuando quiser, eu te ajudo a encontrar a próxima aventura: ${siteUrl}/agenda`;

  const label: Record<string, string> = { pago: "confirmada", pendente: "aguardando pagamento", atrasado: "pagamento pendente" };
  const entries = data.map((reservation: any, index: number) => {
    const agenda = Array.isArray(reservation.agendas) ? reservation.agendas[0] : reservation.agendas;
    const date = agenda?.date ? new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "data a confirmar";
    return `${index + 1}. *${agenda?.title || "Trilha"}*\n   📅 ${date} · ${label[reservation.status_pagamento] || reservation.status_pagamento}`;
  });
  return `🥾 *Suas trilhas e reservas*\n\n${entries.join("\n\n")}\n\nQuer encontrar outra experiência? Diga *encontrar uma trilha*.`;
}

async function trailDetails(request: string, siteUrl: string, agendaId = "") {
  const cleaned = request.replace(/^(ponto de embarque|ponto de encontro|onde embarco|onde encontro|valor da trilha|preco da trilha|valor da|preco da|preco|valor|quanto custa|quero saber o valor|quero saber o preco)\s*/i, "").replace(/^(da|do|de|a|o)\s+(trilha\s+)?/i, "").trim();
  if (!agendaId && cleaned.length < 3) return `Claro! Qual trilha você quer consultar? Por exemplo: *ponto de embarque Pico da Bandeira* ou *valor da Serra do Cipó*.`;
  const terms = searchTerms(cleaned);
  let query = createSupabaseAdmin().from("agendas").select("title,date,meeting_point,price,distance_km");
  if (agendaId) query = query.eq("id", agendaId);
  else for (const term of terms) query = query.ilike("title", `%${term.replace(/[(),]/g, " ")}%`);
  const { data, error } = await query.order("date").limit(1);
  if (error) {
    console.error("[whatsapp-bot] failed to load trail details", error.message);
    return "Não consegui consultar essa trilha agora. Tente novamente em instantes.";
  }
  const agenda = data?.[0];
  if (!agenda) return `Não encontrei uma trilha com o nome *${cleaned}*. Você pode ver todas as opções aqui: ${siteUrl}/agenda`;
  const date = agenda.date ? new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "a confirmar";
  const requestNormalized = normalize(request);
  if (/km|distancia/.test(requestNormalized)) return `A trilha *${agenda.title}* tem ${Number(agenda.distance_km) > 0 ? `${agenda.distance_km} km` : "a distância ainda não informada no cadastro"}.`;
  if (/valor|preco|quanto custa/.test(requestNormalized)) return `O valor da trilha *${agenda.title}* é ${agenda.price != null ? `R$ ${Number(agenda.price).toFixed(2).replace(".", ",")}` : "a confirmar"}.`;
  if (/embarque|encontro/.test(requestNormalized)) return `Os pontos de embarque da trilha *${agenda.title}* são:\n\n${agenda.meeting_point || "Ainda não informados no cadastro."}`;
  return `🥾 *${agenda.title}*\n\n📅 Data: ${date}\n📍 Embarque: ${agenda.meeting_point || "a confirmar"}\n💰 Valor: ${agenda.price != null ? `R$ ${Number(agenda.price).toFixed(2).replace(".", ",")}` : "a confirmar"}\n\nSe quiser reservar, diga *quero agendar* ou acesse: ${siteUrl}/agenda`;
}

async function nextTrail(siteUrl: string) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { data, error } = await createSupabaseAdmin().from("agendas").select("title,date,meeting_point,price,distance_km").gte("date", today).order("date", { ascending: true }).limit(1);
  if (error) {
    console.error("[whatsapp-bot] failed to load next trail", error.message);
    return "Não consegui consultar a agenda agora. Tente novamente em instantes.";
  }
  const agenda = data?.[0];
  if (!agenda) return `Ainda não encontrei uma próxima trilha publicada. Você pode acompanhar as novidades em ${siteUrl}/agenda`;
  const date = agenda.date ? new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "full" }) : "a confirmar";
  return `🥾 *A próxima trilha é ${agenda.title}*\n\n📅 ${date}\n📍 Embarque: ${agenda.meeting_point || "a confirmar"}\n📏 Distância: ${Number(agenda.distance_km) > 0 ? `${agenda.distance_km} km` : "não informada no cadastro"}\n💰 Valor: ${agenda.price != null ? `R$ ${Number(agenda.price).toFixed(2).replace(".", ",")}` : "a confirmar"}\n\nQuer reservar? Posso te levar para o checkout: é só dizer *quero agendar*.\nMais detalhes: ${siteUrl}/agenda`;
}

async function trailCheckoutLink(title: string, siteUrl: string) {
  const { data } = await createSupabaseAdmin().from("agendas").select("id,title").ilike("title", `%${title}%`).order("date").limit(1).maybeSingle();
  if (!data?.id) return null;
  return `${siteUrl}/agenda?agenda=${encodeURIComponent(data.id)}`;
}

async function adminQuery(command: string, activeTrailTitle = "", activeTrailId = ""): Promise<{ text: string; agendaTitle?: string; agendaId?: string }> {
  const supabase = createSupabaseAdmin();
  if (/lista (do )?seguro|seguro/.test(command)) {
    const { data } = await supabase.from("reservas").select("status_pagamento,clients!reservas_client_id_fkey(full_name,phone),agendas(title,date)").in("status_pagamento", ["pago", "pendente"]).order("created_at", { ascending: false }).limit(100);
    return { text: `🛡️ *Lista para seguro*\n\n${(data || []).map((row: any, index: number) => `${index + 1}. ${row.clients?.full_name || "Participante"} — ${row.clients?.phone || "sem telefone"} — ${row.agendas?.title || "Trilha"} — ${row.status_pagamento}`).join("\n") || "Nenhum participante encontrado."}` };
  }
  if (/indic|afiliad|desconto/.test(command)) {
    const [ref,codes,invites]=await Promise.all([supabase.from("referrals").select("status,commission_amount,discount_points"),supabase.from("referral_codes").select("id",{count:"exact",head:true}),supabase.from("corrida_invites").select("status")]);
    if(ref.error||codes.error||invites.error)return {text:"Não consegui consultar todos os registros de indicações. Não vou informar zero sem confirmação."};
    const data=ref.data||[];
    if(/desconto/.test(command))return {text:"*Relatório de descontos por indicação*\nPontos de desconto registrados: "+data.reduce((s,r)=>s+Number(r.discount_points||0),0)+"\nEste relatório não comprova descontos aplicados em compras."};
    return {text:"*Relatório de indicações e afiliados*\nLinks cadastrados: "+(codes.count??0)+"\nIndicações comerciais: "+data.length+"\nConvites da Corrida: "+(invites.data||[]).length+"\n"+(!data.length&&!invites.data?.length?"Nenhuma indicação registrada. Conforme informado pela administração, a divulgação ainda não foi realizada.":"Consulte o painel para detalhes.")};
    return { text: `🤝 *Indicações e descontos*\n\n${(data || []).map((row: any, index: number) => `${index + 1}. ${row.referral_codes?.clients?.full_name || "Afiliado"} — ${row.status} — comissão R$ ${Number(row.commission_amount || 0).toFixed(2).replace(".", ",")} — ${row.discount_points || 0} pontos`).join("\n") || "Nenhuma indicação registrada."}` };
  }
  if (/lucro|preju|financeiro|receita/.test(command)) {
    const reference=searchTerms(command).filter(t=>!["geral","estimado","resultado"].includes(t)).join(" ");
    const candidates = reference?await findAgendaCandidates(reference,true):[];
    if(candidates.length>1)return {text:"Qual edição você quer consultar?\n"+formatAgendaChoices(candidates)};
    const agenda=candidates[0];
    const explicitTrail = Boolean(reference);
    if (explicitTrail && !agenda) return { text: "Não encontrei essa trilha no sistema. Me diga o nome ou a data para eu gerar o relatório correto." };
    let reservationQuery = supabase.from("reservas").select("valor_pago,status_pagamento");
    let costQuery = supabase.from("trilha_custos").select("valor_custo");
    if (agenda) {
      reservationQuery = reservationQuery.eq("agenda_id", agenda.id);
      costQuery = costQuery.eq("agenda_id", agenda.id);
    }
    const [{ data: reservations,error:reservationError }, { data: costs,error:costError }] = await Promise.all([
      reservationQuery,
      costQuery,
    ]);
    if(reservationError||costError)return {text:"Não consegui consultar todos os dados financeiros. Tente novamente; nenhum valor foi estimado."};
    const paid = (reservations || []).filter((row: any) => row.status_pagamento === "pago");
    const pending = (reservations || []).filter((row: any) => row.status_pagamento === "pendente");
    const revenue = paid.reduce((sum: number, row: any) => sum + Number(row.valor_pago || 0), 0);
    const expenses = (costs || []).reduce((sum: number, row: any) => sum + Number(row.valor_custo || 0), 0);
    const heading = agenda ? `📊 *Relatório financeiro — ${agenda.title.trim()}*\n📅 ${new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}` : "📊 *Resumo financeiro geral*";
    return {
      text: `${heading}\n\n✅ Reservas pagas: ${paid.length}\n⏳ Reservas pendentes: ${pending.length}\n💰 Receita confirmada: ${revenue.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}\n🧾 Custos registrados: ${expenses.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}\n📈 Resultado estimado: ${(revenue - expenses).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`,
      agendaTitle: agenda?.title,
      agendaId: agenda?.id,
    };
  }
  return { text: "Posso consultar *lista da van*, *lista do seguro*, *relatório de indicações* ou *relatório financeiro*." };
}

export async function answerBot(context: Context): Promise<BotResponse> {
  void menu; // texto legado mantido apenas para compatibilidade de histórico
  let command = normalize(resolveCommand(context.text));
  const pendingList=context.memory?.pendingAdminList;
  if((pendingList==="van"||pendingList==="seguro")&&context.isAdmin&&context.adminIdentityVerified&&context.adminRole==="owner"&&!context.channel.endsWith("@g.us")&&await isIvaAdminAuthenticated(context.actorId,"operations")&&!/\b(relatorio|lista|admin|offline)\b/.test(command)){
    const candidates=await findAgendaCandidates(command,true);
    if(candidates.length===1)return {text:await passengers(command,candidates[0].id,pendingList),private:false,memory:{pendingAdminList:null}};
    return {text:candidates.length?formatAgendaChoices(candidates):"Não encontrei essa viagem. Qual o nome ou data?",private:false};
  }
  const pendingInput = resolvePendingInput(context.text, context.memory?.pendingInput);
  if (pendingInput.handled) {
    return {
      text: pendingInput.message || "Informação recebida.",
      private: false,
      memory: {
        pendingInput: pendingInput.clear ? null : context.memory?.pendingInput,
        ...(pendingInput.valid && context.memory?.pendingInput === "quantity" ? { participantCount: pendingInput.value } : {}),
        ...(pendingInput.valid && context.memory?.pendingInput === "email" ? { pendingEmail: pendingInput.value } : {}),
      },
    };
  }
  const menuChoice = resolveIvaMenuChoice(command, context.memory?.activeMenu);
  if (menuChoice.action) command = commandForMenuAction(menuChoice.action);
  else if (menuChoice.error) {
    const message = menuChoice.error === "expired"
      ? "Esse menu expirou. Envie *menu* ou *menu perfil* para abrir opções atualizadas."
      : menuChoice.error === "invalid"
        ? "Essa opção não existe no menu aberto. Escolha um dos números apresentados."
        : "Não há um menu ativo para interpretar esse número. Envie *menu* para ver as opções.";
    return { text: message, private: false, memory: { activeMenu: null } };
  }
  const natural = normalize(command);
  const libraryIntent = classifyIvaIntent(context.text);
  const has = (...terms: string[]) => terms.some((term) => natural.includes(term));
  const activeTrailTitle = typeof context.memory?.activeTrailTitle === "string" ? context.memory.activeTrailTitle : "";
  const activeTrailId = typeof context.memory?.activeTrailId === "string" ? context.memory.activeTrailId : "";
  const pendingAction = typeof context.memory?.pendingAction === "string" ? context.memory.pendingAction : "";
  const adminName = context.actorName.trim().split(/\s+/)[0] || "admin";
  if (/^(obrigad[oa]s?|valeu|era so isso|era isso|so isso|pode encerrar|pode fechar|tchau|ate mais|ate logo)$/.test(natural) || /^(muito )?obrigad/.test(natural)) {
    return { text: "Por nada! Fico feliz em ajudar 😊 Se precisar de mim novamente, é só chamar.", private: false, close: true };
  }
  if (/^(nivi|iva|oi nivi|ola nivi|oi iva|ola iva|assiste|assistente|oi assistente|ola assistente|mais trilha|maistrilha)$/.test(natural)) {
    return { text: context.isAdmin ? `Oi, ${adminName}! Estou aqui com você. Pode pedir uma consulta do painel, uma lista de passageiros, um relatório ou qualquer informação da operação.` : "Estou aqui 😊 Pode me dizer o que você precisa: consultar sua conta, encontrar uma trilha, saber o valor, verificar o embarque ou chamar a equipe.", private: false };
  }
  if (parseAdminEmailCommand(context.text)) return { text: "Para autenticar, envie Nivi acesso admin no privado. Use somente o código temporário enviado por e-mail, nunca a senha do painel.", private: false };
  const adminAuthenticated = context.isAdmin && context.adminIdentityVerified === true && !context.channel.endsWith("@g.us") && await isIvaAdminAuthenticated(context.actorId, requiredIvaAdminPermission(command));
  const genericListRequest = /\b(lista (?:da van|de passageiros|de participantes|do seguro|de embarque)|passageiros|quem vai)\b/.test(natural);
  const adminRequest = genericListRequest || has("lista da van", "lista van", "lista do seguro", "lista seguro", "relatorio financeiro", "relatorio de lucro", "relatorio de indicac", "relatorio de desconto", "link de afiliados", "links de afiliados", "lucro", "prejuizo");
  const groupChannel = context.channel.endsWith("@g.us");
  if (adminRequest && (genericListRequest || has("lista van", "lista seguro")) && requiredIvaAdminPermission(command) === "finance") return { text: "Solicite a lista operacional e o relatório financeiro separadamente, com as permissões correspondentes.", private: false };
  if (adminRequest && (!context.isAdmin || !context.adminIdentityVerified || context.adminRole !== "owner")) return { text: "Essa consulta administrativa é restrita ao proprietário autorizado.", private: false };
  if (adminRequest && !adminAuthenticated) return groupChannel
    ? { text: "Essa consulta contém informações restritas. Me chame no privado para autenticar e continuar com segurança.", private: true }
    : { text: await handleAdminEmailCommand(context.actorId,"Nivi acesso admin",false) || "Solicite Nivi acesso admin no privado.", private: false };
  if (adminAuthenticated && genericListRequest) {
    const kind=has("seguro")?"seguro":"van";
    const requested=passengerListSearch(command).replace(/\b(?:vai|ir|ira|seguro|van|embarque)\b/g,"").trim();
    if(!requested)return {text:"De qual viagem você quer a lista "+(kind==="seguro"?"do seguro":"da van")+"? Envie o nome da aventura.",private:false,memory:{pendingAdminList:kind}};
    const candidates=await findAgendaCandidates(requested,true);
    if(candidates.length!==1)return {text:candidates.length?"Qual edição você quer?\n"+formatAgendaChoices(candidates):"Não encontrei essa viagem. Informe o nome ou a data.",private:false,memory:{pendingAdminList:kind}};
    return {text:await passengers(requested,candidates[0].id,kind),private:false,memory:{pendingAdminList:null}};
  }
  if (adminAuthenticated && has("lista do seguro", "lista seguro")) {
    const result = await adminQuery(command, activeTrailTitle, activeTrailId);
    return { text: result.text, private: groupChannel, memory: result.agendaTitle ? { activeTrailTitle: result.agendaTitle, activeTrailId: result.agendaId } : undefined };
  }
  if (adminAuthenticated && genericListRequest) {
    const requestedTrail = passengerListSearch(command) || activeTrailTitle;
    const usesMemory = !passengerListSearch(command) && Boolean(activeTrailTitle);
    return { text: await passengers(requestedTrail, usesMemory ? activeTrailId : ""), private: groupChannel, memory: activeTrailTitle ? { activeTrailTitle, activeTrailId } : undefined };
  }
  if (adminAuthenticated && adminRequest) {
    if (has("lista da van", "lista van", "quem vai")) {
      const requestedTrail = passengerListSearch(command) || activeTrailTitle;
      const usesMemory = !passengerListSearch(command) && Boolean(activeTrailTitle);
      return { text: await passengers(requestedTrail, usesMemory ? activeTrailId : ""), private: groupChannel, memory: activeTrailTitle ? { activeTrailTitle, activeTrailId } : undefined };
    }
    const result = await adminQuery(command, activeTrailTitle, activeTrailId);
    return { text: result.text, private: groupChannel, memory: result.agendaTitle ? { activeTrailTitle: result.agendaTitle, activeTrailId: result.agendaId } : undefined };
  }
  if (libraryIntent.intent === "historico_trilhas") {
    try {
      const past = await listPastAgendas();
      return { text: past.length ? `🥾 *Trilhas já realizadas*\n\n${formatAgendaChoices(past)}\n\nSe quiser detalhes, me diga o nome e, se houver mais de uma edição, a data.` : "Ainda não encontrei trilhas encerradas no histórico.", private: false };
    } catch { return { text: "Não consegui consultar o histórico agora. Posso tentar novamente em instantes.", private: false }; }
  }
  if (["vagas_trilha", "trilha_dificuldade", "trilha_duracao"].includes(libraryIntent.intent)) {
    const reference = activeTrailTitle || context.text;
    try {
      const candidates = await findAgendaCandidates(reference, true);
      if (!candidates.length) return { text: "Não encontrei a edição certa. Você consegue me dizer o nome ou a data da trilha?", private: false };
      if (candidates.length > 1 && !activeTrailTitle) return { text: `Encontrei mais de uma edição parecida. Qual delas você quer consultar?\n\n${formatAgendaChoices(candidates)}`, private: false };
      const agenda = candidates[0];
      if (libraryIntent.intent === "vagas_trilha") {
        const availability = await agendaAvailability(agenda.id, agenda.max_capacity);
        return { text: availability.available == null ? `A edição *${agenda.title}* foi localizada, mas a capacidade não está cadastrada. Vou deixar essa confirmação com a equipe.` : `A edição *${agenda.title}* tem *${availability.available} vaga${availability.available === 1 ? "" : "s"} disponível${availability.available === 1 ? "" : "is"}* neste momento (${availability.reserved}/${availability.capacity} reservadas).`, private: false };
      }
      if (libraryIntent.intent === "trilha_dificuldade") return { text: `A dificuldade cadastrada para *${agenda.title}* é *${agenda.difficulty || "ainda não informada"}*.`, private: false };
      return { text: `A duração prevista de *${agenda.title}* é ${agenda.duration_hours != null ? `de aproximadamente *${agenda.duration_hours} horas*` : "ainda não informada no cadastro"}.`, private: false };
    } catch { return { text: "Não consegui consultar essa informação com segurança agora. Vou deixar a equipe confirmar para você.", private: false }; }
  }
  if (has("proxima trilha", "proximo passeio", "qual e a proxima", "o que vem depois", "proxima experiencia", "qual e essa trilha", "que trilha e essa")) {
    const result = await nextTrail(context.siteUrl);
    const introduction = has("quem voce", "quem e voce", "esta funcionando")
      ? "Estou funcionando sim 😊 Sou a assistente da Mais Trilha Menos Estresse e uso os dados do sistema para ajudar você.\n\n"
      : "";
    return { text: `${introduction}${result}`, private: false };
  }
  if (/^(sim|essa|essa mesmo)$/.test(natural) && pendingAction === "choose_trail" && !activeTrailId) {
    return { text: "Perfeito 😊 Qual das opções você escolheu? Pode me mandar o nome da trilha que eu consulto os detalhes e as vagas agora.", private: false };
  }
  if (activeTrailTitle && has("quantos km", "distancia", "qual a distancia", "quanto custa", "qual o valor", "e o valor", "essa trilha", "ela tem")) {
    return { text: await trailDetails(activeTrailTitle, context.siteUrl, activeTrailId), private: false, memory: { activeTrailTitle, activeTrailId } };
  }
  if (activeTrailTitle && has("qual data", "que data", "que dia", "quando foi", "data da trilha")) {
    const { data: agendaById } = activeTrailId
      ? await createSupabaseAdmin().from("agendas").select("id,title,date").eq("id", activeTrailId).maybeSingle()
      : { data: null };
    const candidates = agendaById ? [] : await findAgendaCandidates(activeTrailTitle, true);
    const agenda = agendaById || candidates[0];
    return agenda
      ? { text: `A trilha *${agenda.title.trim()}* foi em *${new Date(`${agenda.date}T12:00:00`).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}*.`, private: false, memory: { activeTrailTitle: agenda.title, activeTrailId: agenda.id } }
      : { text: "Não encontrei a data dessa trilha no cadastro.", private: false };
  }
  if (has("ponto de embarque", "pontos de embarque", "ponto de encontro", "pontos de encontro", "onde embarco", "onde encontro", "valor da trilha", "preco da trilha", "quero saber o valor", "quero saber o preco", "preco", "quanto custa")) {
    return { text: await trailDetails(command, context.siteUrl), private: false };
  }
  if (has("meus dados", "meu nivel", "minha conta")) command = "perfil";
  else if (has("meus pontos", "quantos pontos", "cashback", "meu xp")) command = "saldo";
  else if (has("afiliado", "indicacao", "convidar")) command = "link";
  else if (has("posicao", "classificacao")) command = "ranking";
  else if (has("checkout", "trilha disponivel", "quero uma trilha", "quero pagar", "preciso pagar", "quero agendar", "quero reservar", "fazer reserva")) command = "comprar";
  if (has("vincular", "conectar meu cadastro", "criar cadastro")) return { text: await startActivation(context.actorId), private: false };
  if (/^ativar$/.test(command)) return { text: await startActivation(context.actorId), private: false };
  const confirmation = normalize(command).match(/^confirmar\s+(\d{6})$/); if (confirmation) return { text: await confirmActivation(context.actorId, confirmation[1]), private: false, menu: true };
  if (/^(menu perfil|perfil menu|opcoes perfil)$/.test(command)) {
    const activeMenu = createIvaMenu("profile");
    return { text: renderIvaMenu(activeMenu), private: false, menu: true, memory: { activeMenu } };
  }
  if (command === "menu") {
    const activeMenu = createIvaMenu("main");
    return { text: renderIvaMenu(activeMenu), private: false, menu: true, memory: { activeMenu } };
  }
  if (!command || /^(oi|ola|bom dia|boa tarde|boa noite|e ai|ola tudo bem)$/.test(command)) {
    return { text: context.isAdmin ? `Oi, ${adminName}! Que bom falar com você. Estou pronta para ajudar com o painel, o grupo, relatórios e consultas da operação.` : "Oi! Que bom falar com você 😊 Como posso ajudar hoje? Posso consultar sua conta, encontrar uma trilha, ajudar com uma reserva ou tirar uma dúvida.", private: false };
  }
  // Uma resposta curta com apenas o nome da trilha deve continuar o assunto
  // anterior usando o cadastro real, não conhecimento geral do modelo.
  if (natural.split(" ").length <= 8) {
    const candidates = await findAgendaCandidates(context.text, true);
    if (candidates.length === 1) {
      const agenda = candidates[0];
      return { text: await trailDetails(agenda.title, context.siteUrl, agenda.id), private: false, memory: { activeTrailTitle: agenda.title, activeTrailId: agenda.id } };
    }
    if (candidates.length > 1) return { text: `Encontrei mais de uma edição. Qual delas você quer consultar?\n\n${formatAgendaChoices(candidates)}`, private: false };
  }
  const client = await linkedClient(context.actorId);
  if (!client && (command === "cadastro" || command === "assinar" || command === "link" || has("cadastro", "me cadastrar", "criar conta", "assinar", "indicacao"))) return { text: `Claro. Para criar seu cadastro e continuar sua inscrição, acesse:\n\n${context.siteUrl}/cadastro?whatsapp=${encodeURIComponent(context.actorId)}\n\nDepois de concluir, envie *IA ativar* para vincular seu acesso.`, private: false };
  const accountRequest = /^(perfil|saldo|ranking|link|minhas trilhas|minhas reservas|comprar|compra|pagar|pagamento)$/.test(command) || has("meus pontos", "quantos pontos", "cashback", "meu xp", "afiliado", "indicacao", "convidar", "posicao", "classificacao");
  if (!client && accountRequest) return { text: `🌿 *Antes de continuar, preciso confirmar seu acesso.*\n\nEnvie *IA ativar* para vincular este WhatsApp ao seu cadastro com segurança.\n\nDepois você poderá consultar pontos, saldo, ranking, trilhas e seu link de indicação.`, private: false };
  if (!client) {
    if (needsOfficialTrailData(context.text)) return { text: safeOfficialDataFallback, private: false };
    const aiReply = await generateWhatsAppAiReply(context.text, context.assistantGuidance);
    return { text: aiReply || `Posso ajudar com dúvidas sobre trilhas, equipamentos e organização. Para consultar sua conta, envie *IA ativar*.`, private: false };
  }
  const privateAccountReply = groupChannel && privateData.test(command);
  if (/^perfil$/.test(command)) { const xp = Number(client.experiencia || 0); const level = Math.floor(xp / 250) + 1; return { text: `🌿 *Seu perfil*\n\n${client.full_name}\n🏅 Nível ${level}\n✨ ${xp} XP\n🎯 ${client.pontos || 0} pontos\n💰 R$ ${Number(client.cashback_saldo || 0).toFixed(2).replace(".", ",")} em saldo${client.membro_vip ? "\n👑 Membro VIP" : ""}`, private: privateAccountReply }; }
  if (/^saldo$/.test(command)) return { text: `💰 *Seu saldo*\n\n🎯 ${client.pontos || 0} pontos\n💳 R$ ${Number(client.cashback_saldo || 0).toFixed(2).replace(".", ",")} disponíveis\n✨ ${client.experiencia || 0} XP`, private: privateAccountReply };
  if (/^link|^indicar/.test(command)) return { text: await referral(client.id, context.siteUrl), private: privateAccountReply };
  if (/^ranking$/.test(command)) { const { data } = await createSupabaseAdmin().from("clients").select("full_name,experiencia").order("experiencia", { ascending: false }).limit(5); return { text: `🏆 *Ranking Mais Trilha*\n\n${(data || []).map((item, index) => `${index + 1}. ${item.full_name} — ${item.experiencia || 0} XP`).join("\n") || "Ainda não há dados suficientes."}`, private: privateAccountReply }; }
  if (/^(comprar|compra|pagar|pagamento)$/.test(command)) {
    const specificLink = activeTrailTitle ? await trailCheckoutLink(activeTrailTitle, context.siteUrl) : null;
    return { text: specificLink ? `🛒 Perfeito! Vou te levar para reservar *${activeTrailTitle}*:\n\n${specificLink}\n\nO pagamento acontece no checkout seguro e só é confirmado pelo provedor oficial.` : `🛒 Vamos encontrar sua próxima aventura!\n\nVeja as trilhas disponíveis: ${context.siteUrl}/agenda\n\nO pagamento é criado no checkout seguro e só é confirmado pelo provedor oficial.`, private: false };
  }
  if (/^minhas trilhas$/.test(command)) return { text: await clientTrails(client.id, context.siteUrl), private: privateAccountReply };
  if (needsOfficialTrailData(context.text)) return { text: safeOfficialDataFallback, private: false };
  const aiReply = await generateWhatsAppAiReply(context.text, context.assistantGuidance);
  return { text: aiReply || "Entendi. Vou te ajudar com isso 😊 Você quer consultar sua conta, encontrar uma trilha, saber o valor, verificar o embarque ou fazer uma reserva?", private: false };
}
