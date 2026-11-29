import { describe, expect, it } from "vitest";
import { redactIvaSecret } from "./redaction";

describe("minimização de segredos no histórico da IVa", () => {
  it("não armazena senha administrativa nem código de vínculo", () => {
    expect(redactIvaSecret("senha MinhaSenhaMuitoSecreta")).toBe("[credencial omitida]");
    expect(redactIvaSecret("IA confirmar 948567")).toBe("[credencial omitida]");
    expect(redactIvaSecret(" 01234567 ")).toBe("[credencial omitida]");
  });
  it("preserva perguntas normais", () => {
    expect(redactIvaSecret("Qual é a próxima trilha?")).toBe("Qual é a próxima trilha?");
  });
  it("não reproduz telefone ou e-mail completos em logs e memória de depuração", () => {
    expect(redactIvaSecret("meu telefone é 31999999999")).toBe("meu telefone é [telefone omitido]");
    expect(redactIvaSecret("cliente@example.com")).toBe("[e-mail omitido]");
  });
});
