import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/whatsapp", () => ({ sendWhatsAppSticker: vi.fn() }));

import { selectIvaSticker } from "./whatsapp-stickers";

describe("figurinhas contextuais da Iva", () => {
  it("seleciona saudação", () => expect(selectIvaSticker("Oi, Iva")?.sticker_id).toBe("oi"));
  it("seleciona agradecimento", () => expect(selectIvaSticker("Obrigado, era só isso")?.sticker_id).toBe("obrigada"));
  it("seleciona aventura para trilha", () => expect(selectIvaSticker("Qual é a próxima trilha?")?.sticker_id).toBe("trilhas"));
  it("bloqueia figurinha em contexto financeiro", () => expect(selectIvaSticker("Meu pagamento caiu?")).toBeNull());
  it("não envia figurinha sem contexto claro", () => expect(selectIvaSticker("Certo")).toBeNull());
});
