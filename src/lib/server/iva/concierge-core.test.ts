import { describe, expect, it } from "vitest";
import { boardingMessage, difficultyWanted, expandSlang, extractTrailTag, nearestBoarding, onlyKnownMoney, parseBoardingPoints, wantsBoarding, wantsIncluded, wantsToBrowse } from "./concierge-core";

const CAPARAO = "📍 SHOPPING PARTAGE - BETIM\n⏰ \n\n📍 VILMA ALIMENTOS - CONTAGEM\n⏰ \n\n📍 PRAÇA DO XANGRILÁ - CONTAGEM\n⏰ \n\n📍 AVENIDA VILARINHO - ANTIGO SHOPPING NORTE\n⏰ \n\n📍 MINAS SHOPPING - EM FRENTE AO HOTEL OURO MINAS\n⏰";
const CONFRA = "🚐🚐*PONTOS DE EMBARQUE* 🚐🚐\n\n1️⃣ Shopping Partage - Betim\n\n2️⃣ Vilma Alimentos - Contagem \n\n3️⃣ Praça do Xangrilá - Contagem\n\n4️⃣ Av Vilarinho - antigo shopping Norte \n\n5️⃣ Minas shopping - em frente ao Hotel Ouro Minas";
const TIRADENTES = "Terminal JK \nMinas shopping \nBig shopping \nPraça da Vilma";

describe("boarding points", () => {
  it("parses the Caparaó list without empty times", () => {
    const p = parseBoardingPoints(CAPARAO);
    expect(p).toHaveLength(5);
    expect(p[0]).toEqual({ name: "Shopping Partage - Betim", time: null });
    expect(p[4].name).toBe("Minas Shopping - em Frente ao Hotel Ouro Minas");
  });
  it("drops the header and numbering emojis", () => {
    const p = parseBoardingPoints(CONFRA);
    expect(p.map((x) => x.name)).toEqual(["Shopping Partage - Betim", "Vilma Alimentos - Contagem", "Praça do Xangrilá - Contagem", "Av Vilarinho - antigo shopping Norte", "Minas shopping - em frente ao Hotel Ouro Minas"]);
  });
  it("attaches times when present", () => {
    expect(parseBoardingPoints("📍 Terminal JK\n⏰ 05h30")[0]).toEqual({ name: "Terminal JK", time: "05h30" });
  });
  it("shows points even without time and asks the region", () => {
    const msg = boardingMessage("Caparaó", parseBoardingPoints(CAPARAO));
    expect(msg).toContain("📍 Shopping Partage - Betim");
    expect(msg).toContain("horários ainda vão ser confirmados");
    expect(msg).toContain("Você mora em qual região?");
  });
  it("picks the nearest point by region", () => {
    const p = parseBoardingPoints(CAPARAO);
    expect(nearestBoarding(p, "moro em betim")?.point.name).toContain("Partage");
    expect(nearestBoarding(p, "sou do eldorado")?.point.name).toContain("Vilma");
    expect(nearestBoarding(p, "venda nova")?.point.name).toContain("Vilarinho");
    expect(nearestBoarding(p, "moro em santa luzia uai")?.point.name).toContain("Vilarinho");
    expect(nearestBoarding(p, "cidade nova")?.point.name).toContain("Minas Shopping");
    const t = parseBoardingPoints(TIRADENTES);
    expect(nearestBoarding(t, "moro na savassi")?.point.name).toBe("Terminal JK");
    expect(nearestBoarding(t, "contagem")?.point.name).toBe("Big shopping");
    expect(nearestBoarding(t, "sei la")).toBeNull();
  });
});

describe("slang and intents", () => {
  it("expands abbreviations", () => {
    expect(expandSlang("vc sabe qto custa? tb quero ir no fds")).toBe("voce sabe quanto custa tambem quero ir no fim de semana");
  });
  it("understands difficulty in many ways", () => {
    expect(difficultyWanted("quero uma trilha difícil, o que vc me recomenda?")).toBe("hard");
    expect(difficultyWanted("tem alguma bem puxada?")).toBe("hard");
    expect(difficultyWanted("algo de boa pra quem nunca fez")).toBe("easy");
    expect(difficultyWanted("quero uma trilha fácil")).toBe("easy");
    expect(difficultyWanted("qual o valor")).toBeNull();
  });
  it("detects boarding, included and browsing", () => {
    expect(wantsBoarding("de onde sai a van?")).toBe(true);
    expect(wantsBoarding("qual o local de embarque")).toBe(true);
    expect(wantsBoarding("Quais são os pontos e horários de embarque?")).toBe(true);
    expect(wantsIncluded("o que ta incluso?")).toBe(true);
    expect(wantsIncluded("tem almoço?")).toBe(true);
    expect(wantsToBrowse("Queria ver uma trilha")).toBe(true);
    expect(wantsToBrowse("quais passeios vcs tem")).toBe(true);
    expect(wantsToBrowse("quero ver uma trilha difícil")).toBe(false);
  });
});

describe("model output guards", () => {
  it("only accepts official prices", () => {
    expect(onlyKnownMoney("Fica R$ 750,00 por pessoa", [750, 190])).toBe(true);
    expect(onlyKnownMoney("Sai por R$ 1.399 em 4x", [1399])).toBe(true);
    expect(onlyKnownMoney("Com desconto fica R$ 650", [750])).toBe(false);
  });
  it("extracts the trail tag", () => {
    expect(extractTrailTag("Te indico o Peruaçu! [[TRILHA:3]]", 5)).toEqual({ text: "Te indico o Peruaçu!", index: 2 });
    expect(extractTrailTag("Oi [[TRILHA:9]]", 5).index).toBeNull();
  });
});

import { wantsRaceStanding } from "./concierge-core";
describe("Corrida standing intent", () => {
  it.each(["meus pontos", "meu rank", "minha colocação", "qual meu ranking?", "em que lugar eu to?", "to em qual posição", "quantos pontos eu tenho", "ver o placar", "como to na corrida", "qual minha posição na corrida", "Ranking", "kd meus pontos"])("detects %s", (t) => expect(wantsRaceStanding(t)).toBe(true));
  it.each(["qual o ponto de embarque", "quanto custa", "quero uma trilha difícil", "qual lugar vocês vão no sábado", "oi tudo bem"])("ignores %s", (t) => expect(wantsRaceStanding(t)).toBe(false));
});

import { raceLinkIntent, raceLinkMessage } from "./concierge-core";
describe("Corrida link intent", () => {
  it.each(["meu link da corrida", "me manda meu link de indicação", "quero indicar um amigo", "como indico alguém?", "link de indicação", "quero participar da corrida", "qual meu link pra indicar amigo", "como faço pra entrar na corrida", "manda o link da corrida pfv"])("detects %s", (t) => expect(raceLinkIntent(t)).toBe(true));
  it.each(["meus pontos", "meu rank", "link de pagamento", "qual o link da agenda", "quero reservar"])("ignores %s", (t) => expect(raceLinkIntent(t)).toBe(false));
  it("explains every way to score", () => {
    const m = raceLinkMessage("https://x/cadastro?ref=ABC12345");
    expect(m).toContain("cadastro?ref=ABC12345");
    expect(m).toContain("+10 pontos");
    expect(m).toContain("mesmo do cadastro");
  });
});
