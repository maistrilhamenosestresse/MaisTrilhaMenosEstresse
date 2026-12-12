import { describe, expect, it, vi, beforeAll } from "vitest";
vi.mock("server-only", () => ({}));

let m: typeof import("./aws");
beforeAll(async () => {
  process.env.R2_ACCOUNT_ID = "acc";
  process.env.R2_ACCESS_KEY_ID = "k";
  process.env.R2_SECRET_ACCESS_KEY = "s";
  process.env.AWS_S3_BUCKET_NAME = "maistrilha-menosestresse";
  process.env.AWS_REGION = "us-east-2";
  m = await import("./aws");
});

describe("media references on R2", () => {
  it("uses the R2 buckets and public domain", () => {
    expect(m.R2_ENABLED).toBe(true);
    expect(m.BUCKET_NAME).toBe("maistrilha-midia");
    expect(m.PRIVATE_BUCKET_NAME).toBe("maistrilha-privado");
    expect(m.publicMediaUrl("media/images/a b.jpg")).toBe("https://media.maistrilhasmenosestresse.com/media/images/a%20b.jpg");
    expect(m.privateMediaRef("signatures/x.png")).toBe("/api/media/private/signatures/x.png");
    expect(m.STORAGE_PUT_EXTRAS).toEqual({});
  });
  it("parses old S3 links, new public links and private paths", () => {
    expect(m.parseMediaRef("https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/signatures/invite/a.png")).toEqual({ key: "signatures/invite/a.png", private: true });
    expect(m.parseMediaRef("https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/media/images/a.jpg")).toEqual({ key: "media/images/a.jpg", private: false });
    expect(m.parseMediaRef("https://media.maistrilhasmenosestresse.com/produtos/p.png")).toEqual({ key: "produtos/p.png", private: false });
    expect(m.parseMediaRef("/api/media/private/cadastro-docs/f.heic")).toEqual({ key: "cadastro-docs/f.heic", private: true });
  });
  it("rejects foreign or unsafe references", () => {
    expect(m.parseMediaRef("https://evil.example.com/signatures/a.png")).toBeNull();
    expect(m.parseMediaRef("http://media.maistrilhasmenosestresse.com/a.png")).toBeNull();
    expect(m.parseMediaRef("/api/media/private/../etc/passwd")).toBeNull();
    expect(m.isOwnMediaUrl("https://media.maistrilhasmenosestresse.com/signatures/a.png", { prefix: "signatures/" })).toBe(true);
    expect(m.isOwnMediaUrl("https://media.maistrilhasmenosestresse.com/produtos/a.png", { prefix: "signatures/" })).toBe(false);
  });
});
