import "server-only";

import { sendWhatsAppSticker } from "@/lib/whatsapp";
import stickerCatalogJson from "../iva_biblioteca_v1/sticker_catalog.json";
import { classifyIvaIntent, type IvaIntentMatch, normalizeIvaText } from "./iva/library";

type StickerCatalogItem = {
  sticker_id: string; intent: string; emotion: string; file_path: string | null; keywords: string[];
  tone: string; priority: number; enabled: boolean; cooldown_seconds: number; usage_count: number; avoid_in: string[];
};

const stickerCatalog = stickerCatalogJson as StickerCatalogItem[];
const lastStickerAt = new Map<string, number>();
const sessionUsage = new Map<string, number>();

export function selectIvaSticker(message: string, response = "", providedClassification?: IvaIntentMatch): StickerCatalogItem | null {
  const input = normalizeIvaText(message);
  const combined = `${input} ${normalizeIvaText(response)}`;
  const classification = providedClassification || classifyIvaIntent(message);
  if (classification.confidence < 0.45) return null;
  if (["moderacao", "pagamentos", "admin"].includes(classification.category) || ["urgent", "deny", "admin_private"].includes(classification.data_source)) return null;

  return stickerCatalog
    .filter((item) => item.enabled && item.file_path)
    .map((item) => {
      const intentScore = item.intent === classification.intent ? 100 : 0;
      const keywordScore = item.keywords.filter((keyword) => combined.includes(normalizeIvaText(keyword))).length * 12;
      return { item, score: intentScore + keywordScore + item.priority / 10 };
    })
    .filter(({ score }) => score >= 18)
    .sort((left, right) => right.score - left.score)[0]?.item || null;
}

export async function maybeSendIvaSticker(target: string, message: string, response = "", classification?: IvaIntentMatch) {
  if (process.env.WHATSAPP_STICKERS_ENABLED === "false") return false;
  const sticker = selectIvaSticker(message, response, classification);
  if (!sticker?.file_path) return false;

  const configuredSeconds = Number(process.env.WHATSAPP_STICKER_COOLDOWN_SECONDS || sticker.cooldown_seconds);
  const cooldownMs = Math.max(60, configuredSeconds) * 1000;
  const previous = lastStickerAt.get(target) || 0;
  if (Date.now() - previous < cooldownMs) return false;

  const sent = await sendWhatsAppSticker(target, sticker.file_path);
  if (sent) {
    lastStickerAt.set(target, Date.now());
    sessionUsage.set(sticker.sticker_id, (sessionUsage.get(sticker.sticker_id) || sticker.usage_count) + 1);
  }
  return sent;
}
