export type SaleOptions = { assured_installments: number; pix_enabled: boolean; valid_minutes: number; pix_discount: number; card_discount: number };
export const defaultSaleOptions: SaleOptions = { assured_installments: 0, pix_enabled: true, valid_minutes: 60, pix_discount: 0, card_discount: 0 };
export function parseSaleOptions(value: unknown): SaleOptions {
  if (!value || typeof value !== "object") throw new Error("Configuração InfinitePay inválida");
  const v = value as Record<string, unknown>;
  const n = (key: string, min: number, max: number, integer = false) => {
    const x = v[key];
    if (typeof x !== "number" || !Number.isFinite(x) || x < min || x > max || (integer && !Number.isInteger(x))) throw new Error("Configuração InfinitePay inválida: " + key);
    return x;
  };
  if (typeof v.pix_enabled !== "boolean") throw new Error("Pix inválido");
  return { assured_installments: n("assured_installments",0,12,true), pix_enabled:v.pix_enabled, valid_minutes:n("valid_minutes",15,1440,true), pix_discount:n("pix_discount",0,99), card_discount:n("card_discount",0,99) };
}
