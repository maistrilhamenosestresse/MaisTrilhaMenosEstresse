// Pure helpers for Nivi's conversational concierge (no I/O, unit-tested).

export function plain(text: string) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

// Common WhatsApp slang/abbreviations → plain Portuguese, so simple rules and the model see the same meaning.
const SLANG: Array<[RegExp, string]> = [
  [/\bvc(s)?\b/g, "voce$1"], [/\bc[eê]\b/g, "voce"], [/\btb(m)?\b/g, "tambem"], [/\bpq\b/g, "por que"], [/\bq\b/g, "que"],
  [/\bqto(s)?\b|\bqnt(o|os)?\b/g, "quanto"], [/\bqdo\b|\bqnd\b/g, "quando"], [/\bhj\b/g, "hoje"], [/\bfds\b/g, "fim de semana"],
  [/\btd\b/g, "tudo"], [/\bmto\b|\bmt\b/g, "muito"], [/\bblz\b/g, "beleza"], [/\bvlw\b/g, "valeu"], [/\bobg\b/g, "obrigado"],
  [/\bnd\b/g, "nada"], [/\bmsm\b/g, "mesmo"], [/\bp\/|\bpra\b|\bpro\b/g, "para"], [/\bto\b/g, "estou"], [/\bta\b/g, "esta"],
  [/\bqr(o)?\b|\bker(o)?\b/g, "quero"], [/\bn\b/g, "nao"], [/\bs\b/g, "sim"], [/\bagr\b/g, "agora"], [/\bctz\b/g, "certeza"],
  [/\bonde (?:eh|e) que\b/g, "onde"], [/\bbusao\b|\bvan\b|\bonibus\b/g, "transporte"],
];
export function expandSlang(text: string) {
  let t = plain(text);
  for (const [re, to] of SLANG) t = t.replace(re, to);
  return t.replace(/\s+/g, " ").trim();
}

export type Level = "easy" | "medium" | "hard";
export function difficultyWanted(text: string): Level | null {
  const t = expandSlang(text);
  if (/\b(dificil|dificeis|pesad[ao]s?|puxad[ao]s?|cascuda|raiz|hard|desafi\w*|radical|avancad[ao]|cabulosa|brab[ao]|tensa)\b/.test(t)) return "hard";
  if (/\b(moderad[ao]|media|intermediari[ao])\b/.test(t)) return "medium";
  if (/\b(facil|faceis|leve|levinha|tranquil[ao]|suave|de boa|light|iniciante|primeira vez|nunca fiz|sedentari[ao]|crianca|idos[ao])\b/.test(t)) return "easy";
  return null;
}
export function wantsBoarding(text: string) {
  const t = expandSlang(text);
  return /\b(embarque|embarca\w*|embarco|ponto de encontro|pontos? de saida|onde (?:sai|saimos|pega|pego|a gente pega|encontra)|de onde sai|local de saida|pega(?:r)? o transporte|horario de saida|que horas sai)\b/.test(t);
}
export function wantsIncluded(text: string) {
  const t = expandSlang(text);
  return /\b(inclus[oa]s?|inclui|incluid[oa]|ta incluso|tem (?:almoco|cafe|hospedagem|transporte|seguro|guia)|o que vem|o que tem no pacote|pacote inclui)\b/.test(t);
}
export function wantsToBrowse(text: string) {
  const t = expandSlang(text);
  return /\b(ver|conhecer|olhar|mostra\w*|quais|lista\w*|tem|opcoes de)\b.*\b(trilhas?|passeios?|aventuras?|viage\w*|roles?|rolezinhos?|excursa\w*)\b/.test(t) && !difficultyWanted(text);
}

export type BoardingPoint = { name: string; time: string | null };
export function parseBoardingPoints(raw: string | null | undefined): BoardingPoint[] {
  if (!raw) return [];
  const out: BoardingPoint[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const clean = line.replace(/\*/g, "").trim();
    if (!clean) continue;
    const timeOnly = /^⏰️?\s*(.*)$/u.exec(clean);
    if (timeOnly) {
      const time = timeOnly[1].trim();
      if (out.length && time) out[out.length - 1].time = time;
      continue;
    }
    if (/pontos? de embarque/i.test(plain(clean))) continue;
    const name = clean.replace(/^[\s\p{Extended_Pictographic}️⃣#*0-9.)\-–•:]+/u, "").replace(/\s+/g, " ").trim();
    if (name.length < 3) continue;
    const timeInline = /(?:[-–|,]|\bàs?\b)\s*(\d{1,2}\s*(?:h|:)\s*\d{0,2})\s*$/i.exec(name);
    out.push({ name: titleCase(timeInline ? name.slice(0, timeInline.index).trim() : name), time: timeInline ? timeInline[1].replace(/\s/g, "") : null });
  }
  return out;
}
function titleCase(s: string) {
  if (s !== s.toUpperCase()) return s;
  const small = new Set(["de", "da", "do", "das", "dos", "e", "ao", "em", "a", "o"]);
  return s.toLocaleLowerCase("pt-BR").split(" ").map((w, i) => (i && small.has(w)) ? w : w.replace(/^\p{L}/u, (c) => c.toLocaleUpperCase("pt-BR"))).join(" ").replace(/\bBh\b/g, "BH").replace(/\bJk\b/g, "JK");
}

// Zones of the Belo Horizonte metro area used to pick the closest boarding point.
type Zone = "betim" | "contagem" | "centro" | "norte" | "nordeste";
export function pointZone(name: string): Zone | null {
  const t = plain(name);
  if (/\b(partage|betim)\b/.test(t)) return "betim";
  if (/\b(vilma|xangrila|cemig|big shopping|contagem|eldorado)\b/.test(t)) return "contagem";
  if (/\b(vilarinho|shopping norte|venda nova|estacao vilarinho)\b/.test(t)) return "norte";
  if (/\b(minas shopping|ouro minas|cristiano machado)\b/.test(t)) return "nordeste";
  if (/\b(jk|rodoviari\w*|praca da estacao|centro|savassi|praca sete)\b/.test(t)) return "centro";
  return null;
}
const REGIONS: Array<{ re: RegExp; label: string; zones: Zone[] }> = [
  { re: /\b(betim|igarape|mateus leme|juatuba|sao joaquim de bicas|brumadinho|citrolandia|imbiruçu|imbirucu|teresopolis|pteb)\b/, label: "Betim e região", zones: ["betim", "contagem", "centro", "norte", "nordeste"] },
  { re: /\b(contagem|eldorado|ressaca|industrial|riacho|petrolandia|nacional|inconfidentes|novo eldorado|agua branca|ibirite|sarzedo|sao joaquim|cidade industrial|xangrila|tropical|amazonas)\b/, label: "Contagem e região", zones: ["contagem", "betim", "centro", "norte", "nordeste"] },
  { re: /\b(barreiro|gameleira|nova suica|calafate|prado|buritis|estoril|oeste|nova lima|jardim america|havai|salgado filho)\b/, label: "região Oeste/Barreiro", zones: ["contagem", "centro", "betim", "nordeste", "norte"] },
  { re: /\b(centro|savassi|funcionarios|lourdes|santo agostinho|barro preto|centro sul|serra|santa efigenia|sion|anchieta|cruzeiro|carmo|mangabeiras|belvedere|lagoinha|carlos prates|padre eustaquio|santa tereza|floresta|bonfim)\b/, label: "região Centro-Sul", zones: ["centro", "nordeste", "contagem", "norte", "betim"] },
  { re: /\b(venda nova|norte|pampulha|santa luzia|vespasiano|ribeirao das neves|neves|lagoa santa|confins|sao benedito|planalto|jaqueline|europa|mantiqueira|copacabana|santa monica|ouro preto|jardim atlantico|itapoa|castelo|heliopolis|guarani|tupi|primeiro de maio|justinopolis|pedro leopoldo|ceu azul|letícia|leticia|rio branco|candelaria)\b/, label: "região Norte/Venda Nova/Pampulha", zones: ["norte", "nordeste", "centro", "contagem", "betim"] },
  { re: /\b(nordeste|leste|sabara|cidade nova|uniao|sao paulo|ipiranga|silveira|cachoeirinha|concordia|sagrada familia|horto|santa ines|caiçara|caicara|pompeia|esplanada|vera cruz|taquaril|nova vista|ribeiro de abreu|aarao reis|paulo vi|goiania|dona clara|palmares|fernao dias|eymard|nova floresta|jardim vitoria|caete|ravena)\b/, label: "região Nordeste/Leste", zones: ["nordeste", "norte", "centro", "contagem", "betim"] },
];
export function regionOf(text: string) {
  const t = plain(text);
  return REGIONS.find((r) => r.re.test(t)) || null;
}
export function nearestBoarding(points: BoardingPoint[], text: string) {
  const region = regionOf(text);
  if (!region || !points.length) return null;
  for (const zone of region.zones) {
    const p = points.find((x) => pointZone(x.name) === zone);
    if (p) return { point: p, region: region.label };
  }
  return null;
}

export function boardingMessage(title: string, points: BoardingPoint[], askRegion = true) {
  if (!points.length) return `Os pontos de embarque de *${title}* ainda não foram divulgados. Assim que a equipe confirmar, eu te aviso por aqui! 🧡`;
  const anyTime = points.some((p) => p.time);
  const list = points.map((p) => `📍 ${p.name}${p.time ? " — " + p.time : ""}`).join("\n");
  return `Esses são os pontos de embarque de *${title}* 🚐\n\n${list}${anyTime ? "" : "\n\nOs horários ainda vão ser confirmados pela equipe, tá? Avisamos antes da viagem."}${askRegion && points.length > 1 ? "\n\nVocê mora em qual região? Te falo qual ponto fica mais pertinho de você 😉" : ""}`;
}
export function nearestMessage(title: string, match: { point: BoardingPoint; region: string }) {
  return `Pra quem está em ${match.region}, o ponto mais prático é:\n\n📍 *${match.point.name}*${match.point.time ? "\n⏰ " + match.point.time : "\n⏰ Horário a confirmar"}\n\nQuer que eu já veja as vagas de *${title}* pra você?`;
}

// Reject model answers that mention money values that do not exist in the official data.
export function moneyValues(text: string) {
  return [...text.matchAll(/R\$\s?(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{2}))?/g)].map((m) => Number(m[1].replace(/\./g, "")) + (m[2] ? Number(m[2]) / 100 : 0));
}
export function onlyKnownMoney(text: string, allowed: number[]) {
  return moneyValues(text).every((v) => allowed.some((a) => Math.abs(a - v) < 0.01));
}

export type ConciergeTrail = {
  id: string; title: string; date: string; price: number | null; available: number | null;
  difficulty: string | null; duration_hours: number | null; distance_km: number | null;
  description: string | null; meeting_point: string | null; requirements?: string | null;
};
const LEVEL: Record<string, string> = { easy: "fácil", medium: "moderada", hard: "difícil" };
export function trailFacts(a: ConciergeTrail, n: number) {
  const date = new Date(a.date.slice(0, 10) + "T12:00:00").toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  const points = parseBoardingPoints(a.meeting_point).map((p) => p.name + (p.time ? " (" + p.time + ")" : "")).join("; ");
  const desc = (a.description || "").replace(/\n{2,}/g, "\n").slice(0, 1800);
  return [
    `### TRILHA ${n}: ${a.title}`,
    `Data: ${date}`,
    `Valor por pessoa: ${a.price == null ? "a confirmar" : "R$ " + Number(a.price).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
    `Vagas: ${a.available == null ? "a confirmar" : a.available === 0 ? "esgotado" : a.available}`,
    `Dificuldade cadastrada: ${a.difficulty ? LEVEL[a.difficulty] || a.difficulty : "não informada"} (pode estar desatualizada; confie mais na descrição)`,
    `Pontos de embarque: ${points || "ainda não divulgados"}`,
    a.requirements ? `Requisitos: ${a.requirements.slice(0, 300)}` : "",
    `Descrição oficial:\n${desc || "(sem descrição)"}`,
  ].filter(Boolean).join("\n");
}
export function extractTrailTag(reply: string, count: number) {
  const m = /\[\[\s*TRILHA\s*:\s*(\d{1,2})\s*\]\]/i.exec(reply);
  const n = m ? Number(m[1]) : 0;
  return { text: reply.replace(/\[\[[^\]]*\]\]/g, "").replace(/\n{3,}/g, "\n\n").trim(), index: n >= 1 && n <= count ? n - 1 : null };
}

// "meus pontos", "meu rank", "em que lugar to?", "minha colocação"... → Corrida profile link.
export function wantsRaceStanding(text: string) {
  const t = expandSlang(text);
  if (wantsBoarding(text)) return false;
  if (/\b(rank\w*|rankin|colocacao|classificacao|placar|pontuacao|leaderboard|top ?10|top ?20)\b/.test(t)) return true;
  if (/\b(meus?|minhas?|quantos|quantas|qual|ver|consultar|saber|conferir)\b.{0,25}\b(pontos|pontinhos|pts|posicao|xp)\b/.test(t)) return true;
  if (/\b(pontos|posicao)\b.{0,20}\b(corrida|meus?|minha|eu)\b/.test(t)) return true;
  if (/\b(em )?(que|qual) (lugar|posicao)\b.{0,15}\b(estou|eu|fiquei|tou|esta|to)\b|\b(estou|to|fiquei|tou) em (que|qual) (lugar|posicao)\b/.test(t)) return true;
  if (/\b(minha corrida|como (estou|to|ta) na corrida|corrida (meus|minha))\b/.test(t)) return true;
  return false;
}

// "meu link da corrida", "quero indicar", "link de indicação", "como participo da corrida"...
export function raceLinkIntent(text: string) {
  const t = expandSlang(text);
  return /\b(link|convite|codigo)\b.{0,30}\b(corrida|indica\w*|indicar)\b|\b(meu|o meu|manda\w*|envia\w*|quero|qual)\b.{0,12}\blink\b.{0,20}\b(corrida|indica\w*|amigo)|\b(quero|como|posso|vou)\s+(eu\s+)?(indicar|indico|participar da corrida|entrar na corrida|me inscrever na corrida)\b|\b(inscri\w*|participar|entrar)\b.{0,15}\bcorrida\b/.test(t);
}
export function raceLinkMessage(url: string) {
  return "🏃‍♀️ *Seu link da Corrida Mais Trilha*\n" + url + "\n\n*Como funcionam as indicações:*\n1️⃣ Mande o link para um amigo. Ele faz o cadastro pelo link, aceita os termos e usa o WhatsApp dele.\n2️⃣ Cadastro concluído: *+10 pontos* pra você.\n3️⃣ Ele entra no grupo oficial com o mesmo número do cadastro: *+10 pontos*.\n4️⃣ Depois disso, cada viagem que ele pagar: *+10 pontos*.\n\n💬 Você também pontua: *+1* por mensagem ou reação no grupo e *+10* por cada viagem sua.\n\n⚠️ Só conta se o WhatsApp for o mesmo do cadastro. Não vale indicar a si mesmo nem quem já tem cadastro.\n\nPra ver sua posição, é só mandar *meu rank*. Boa corrida! 🧡";
}
export function raceJoinMessage() {
  return "Você ainda não entrou na Corrida Mais Trilha, por isso ainda não tem link de indicação. 🏃‍♀️\n\nÉ rapidinho: toque abaixo, entre com sua conta e aceite as regras. Depois me chama com *meu link da corrida* que eu te mando o seu link e explico como ganhar pontos. 🧡";
}
