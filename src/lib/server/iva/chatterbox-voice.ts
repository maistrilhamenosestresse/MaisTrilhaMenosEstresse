import "server-only";
import { synthesizeKokoroSpeech } from "@/lib/server/voice";

export async function synthesizeChatterboxSpeech(text: string): Promise<Uint8Array | null> {
  if (process.env.IVA_CHATTERBOX_ENABLED !== "true") return null;
  const endpoint = process.env.CHATTERBOX_TTS_ENDPOINT;
  if (!endpoint) return null;
  let url: URL;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return null;
  try {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json",
      ...(process.env.CHATTERBOX_TTS_API_KEY ? { Authorization: `Bearer ${process.env.CHATTERBOX_TTS_API_KEY}` } : {}) },
      body: JSON.stringify({ model: process.env.CHATTERBOX_TTS_MODEL || "ResembleAI/Chatterbox-Multilingual-pt-br",
        input: text.slice(0, 3000), language: "pt-BR", response_format: "opus" }),
      cache: "no-store", signal: AbortSignal.timeout(45_000) });
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 4 || String.fromCharCode(...bytes.slice(0, 4)) !== "OggS") return null;
    return bytes;
  } catch { return null; }
}

export async function synthesizeIvaSpeech(text: string): Promise<Uint8Array | null> {
  return await synthesizeChatterboxSpeech(text) || synthesizeKokoroSpeech(text);
}

export async function benchmarkIvaVoiceLatency(text: string) {
  const startChatterbox = performance.now();
  const chatterbox = await synthesizeChatterboxSpeech(text);
  const chatterboxMs = Math.round(performance.now() - startChatterbox);
  const startKokoro = performance.now();
  const kokoro = await synthesizeKokoroSpeech(text);
  return { chatterbox: { ok: Boolean(chatterbox), latencyMs: chatterboxMs, bytes: chatterbox?.byteLength || 0 },
    kokoro: { ok: Boolean(kokoro), latencyMs: Math.round(performance.now() - startKokoro), bytes: kokoro?.byteLength || 0 },
    naturalness: "requires_human_pt_br_review" as const };
}
