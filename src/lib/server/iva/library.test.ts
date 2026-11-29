import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classifyIvaIntent, isIvaInvocation, ivaIntents, ivaPolicies, mentionsIvaAdmin } from "./library";

const libraryDir = path.join(process.cwd(), "src", "lib", "iva_biblioteca_v1");
const readJsonl = (name: string) => readFileSync(path.join(libraryDir, name), "utf8").split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));

describe("Biblioteca IVa 1.0", () => {
  it("mantém manifesto e JSONL estruturalmente íntegros", () => {
    const manifest = JSON.parse(readFileSync(path.join(libraryDir, "manifest.json"), "utf8"));
    const utterances = readJsonl("utterances.jsonl");
    const dialogues = readJsonl("dialogues.jsonl");
    const known = new Set(ivaIntents.map((item) => item.intent));
    expect(ivaIntents).toHaveLength(manifest.intents);
    expect(utterances).toHaveLength(manifest.utterances);
    expect(dialogues).toHaveLength(manifest.dialogues);
    expect(utterances.every((item) => known.has(item.intent))).toBe(true);
    expect(dialogues.every((item) => known.has(item.intent))).toBe(true);
  });

  it.each([
    ["Ô Iva, qual é a próxima trilha?", "agenda_proximas"],
    ["Nívia, onde é o ponto de embarque?", "embarque_local"],
    ["Ainda tem vaga?", "vagas_trilha"],
    ["Me passa meu link de afiliado", "afiliado_link"],
    ["Quantos km são?", "trilha_distancia"],
    ["Quais trilhas já aconteceram?", "historico_trilhas"],
  ])("recupera seletivamente a intenção de %s", (text, expected) => {
    expect(classifyIvaIntent(text).intent).toBe(expected);
  });

  it("reconhece chamada direta sem falso positivo por substring", () => {
    expect(isIvaInvocation("Iva, me ajuda")).toBe(true);
    expect(isIvaInvocation("Assistente virtual, me ajuda")).toBe(true);
    expect(isIvaInvocation("A Nívia respondeu")).toBe(false);
    expect(isIvaInvocation("A viagem foi ótima")).toBe(false);
  });

  it("preserva o modo equilibrado de 300 segundos", () => {
    expect(ivaPolicies.mode).toBe("balanced");
    expect(ivaPolicies.admin_wait_seconds).toBe(300);
    expect(ivaPolicies.human_answer).toBe("cancel_only_if_related_and_sufficient");
  });

  it("usa somente cenários comportamentais coerentes da biblioteca sintética", () => {
    type Dialogue = { scenario: string; expected_action: string; messages?: Array<{ role: string; content: string }> };
    const dialogues = readJsonl("dialogues.jsonl") as Dialogue[];
    const participantText = (dialogue: Dialogue) => dialogue.messages?.find((message) => message.role === "participant")?.content || "";
    const trustedDirect = dialogues.filter((dialogue) => dialogue.scenario === "direct" && isIvaInvocation(participantText(dialogue)));
    const trustedAdminWait = dialogues.filter((dialogue) => dialogue.scenario === "admin_mention" && mentionsIvaAdmin(participantText(dialogue)) && !isIvaInvocation(participantText(dialogue)));
    expect(trustedDirect.length).toBeGreaterThan(0);
    expect(trustedDirect.every((dialogue) => ["RESPOND_NOW", "PRIVATE_AUTH", "ESCALATE_URGENT", "DENY"].includes(dialogue.expected_action))).toBe(true);
    // A versão 1.0 não possui cenário admin_mention cujo texto realmente cite
    // um administrador sem também chamar a IVa. O teste registra essa limitação
    // para impedir que exemplos sintéticos incorretos virem regra de produção.
    expect(trustedAdminWait).toHaveLength(0);
  });
});
