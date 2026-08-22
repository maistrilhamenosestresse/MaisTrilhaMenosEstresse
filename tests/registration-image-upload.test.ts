/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { describe, expect, it } from "vitest";
import { dataUrlToBlob } from "../src/lib/client/registration-image-upload";

describe("upload de documentos do cadastro", () => {
  it("converte uma assinatura PNG sem depender de fetch(data:)", async () => {
    const blob = dataUrlToBlob("data:image/png;base64,iVBORw0KGgo=");

    expect(blob.type).toBe("image/png");
    expect(blob.size).toBe(8);
    expect(Array.from(new Uint8Array(await blob.arrayBuffer()))).toEqual([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
  });

  it("rejeita uma assinatura sem data URL válida", () => {
    expect(() => dataUrlToBlob("assinatura-invalida")).toThrow("Assinatura inválida");
  });
});
