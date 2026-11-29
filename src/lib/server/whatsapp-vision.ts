import "server-only";
import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export type MediaSafetyCategory = "adult_nudity" | "sexual_content" | "graphic_violence" | "weapons" | "drugs" | "hate_symbols" | "self_harm" | "harassment";
export type MediaSafety = { status: "safe" | "review" | "high_risk" | "critical" | "unavailable"; categories: MediaSafetyCategory[]; confidence: number; requiresHumanReview: boolean; urgentEscalation: boolean };
export type VisionResult = { description: string; extractedText?: string; confidence?: number; paymentConfirmed: false; safety: MediaSafety };

const imageMimeTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const videoMimeTypes = new Set(["video/mp4", "video/3gpp", "video/webm", "video/quicktime"]);
const safetyCategories = new Set<MediaSafetyCategory>(["adult_nudity", "sexual_content", "graphic_violence", "weapons", "drugs", "hate_symbols", "self_harm", "harassment"]);
const execFile = promisify(execFileCallback);

function maxMediaBytes(kind: "image" | "video") { return Math.max(1, Number(process.env[kind === "video" ? "WHATSAPP_VIDEO_MAX_MB" : "WHATSAPP_MEDIA_MAX_MB"] || (kind === "video" ? 40 : 15))) * 1024 * 1024; }
function dataUri(bytes: Uint8Array, mime: string) { return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`; }
function unavailableSafety(): MediaSafety { return { status: "unavailable", categories: [], confidence: 0, requiresHumanReview: true, urgentEscalation: false }; }
function parseJson(raw: string): Record<string, unknown> | null { try { return JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) as Record<string, unknown>; } catch { return null; } }
function parseSafety(input: unknown): MediaSafety {
  if (!input || typeof input !== "object") return unavailableSafety();
  const value = input as Record<string, unknown>;
  const categories = Array.isArray(value.categories) ? value.categories.filter((item): item is MediaSafetyCategory => typeof item === "string" && safetyCategories.has(item as MediaSafetyCategory)) : [];
  const reportedStatus = ["safe", "review", "high_risk", "critical"].includes(String(value.status)) ? String(value.status) as MediaSafety["status"] : "unavailable";
  const status = categories.length && reportedStatus === "safe" ? "review" : reportedStatus === "unavailable" && categories.length ? "review" : reportedStatus;
  const confidence = Math.min(1, Math.max(0, Number(value.confidence ?? (categories.length ? 0.6 : 0.7))));
  const urgentEscalation = Boolean(value.urgentEscalation) || (status === "critical" && categories.some((category) => category === "graphic_violence" || category === "self_harm"));
  return { status, categories, confidence, requiresHumanReview: status !== "safe" || Boolean(value.requiresHumanReview), urgentEscalation };
}

async function downloadWhatsAppMedia(input: { fileUrl?: string; mimeType?: string }, kind: "image" | "video") {
  const fileUrl = String(input.fileUrl || ""); const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
  if (!fileUrl || !baseUrl) return null;
  // WA-AKG is the only permitted media origin; private URLs never leave our server.
  const url = fileUrl.startsWith("/") ? `${baseUrl}${fileUrl}` : fileUrl.startsWith(`${baseUrl}/`) ? fileUrl : "";
  if (!url) return null;
  let response: Response;
  try {
    response = await fetch(url, { headers: { "X-API-Key": process.env.WA_AKG_API_KEY || "" }, signal: AbortSignal.timeout(15_000) });
  } catch (error) {
    console.error("[WhatsApp Vision] Midia privada indisponivel", error instanceof Error ? error.name : "erro");
    return null;
  }
  if (!response.ok) return null;
  const mime = (input.mimeType || response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  const allowed = kind === "image" ? imageMimeTypes : videoMimeTypes;
  if (!allowed.has(mime) || Number(response.headers.get("content-length") || 0) > maxMediaBytes(kind)) return null;
  const bytes = new Uint8Array(await response.arrayBuffer());
  return !bytes.byteLength || bytes.byteLength > maxMediaBytes(kind) ? null : { bytes, mime };
}

async function askNvidia(content: Array<Record<string, unknown>>) {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey || process.env.WHATSAPP_VISION_ENABLED === "false" || process.env.WHATSAPP_MEDIA_AI_CONSENT_ENABLED === "false") return null;
  const baseUrl = (process.env.NVIDIA_NIM_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
  const prompt = "Voce faz analise visual de seguranca e OCR para a assistente Mais Trilha. Nao identifique pessoas, nao invente localizacao e nunca confirme pagamentos por imagens. Classifique somente em: adult_nudity, sexual_content, graphic_violence, weapons, drugs, hate_symbols, self_harm, harassment. Se houver incerteza, use review e requiresHumanReview=true. Uma imagem isolada nao autoriza bloquear grupo. Responda SOMENTE JSON valido: {description:string,extractedText:string,confidence:number,safety:{status:'safe'|'review'|'high_risk'|'critical',categories:string[],confidence:number,requiresHumanReview:boolean,urgentEscalation:boolean}}.";
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` }, body: JSON.stringify({ model: process.env.NVIDIA_VISION_MODEL || "moonshotai/kimi-k3", temperature: 0, max_tokens: 350, stream: false, messages: [{ role: "system", content: prompt }, { role: "user", content }] }), cache: "no-store", signal: AbortSignal.timeout(Math.max(30_000, Number(process.env.WHATSAPP_VISION_TIMEOUT_MS || 90_000))) });
    if (!response.ok) { console.error("[WhatsApp Vision] NVIDIA NIM respondeu", response.status); return null; }
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    const raw = data.choices?.[0]?.message?.content || "";
    // NIM deployments occasionally return useful prose despite the JSON
    // instruction. Preserve the description, but never mark unclassified
    // content as safe.
    return parseJson(raw) || (raw.trim() ? { description: raw.trim(), safety: unavailableSafety() } : null);
  } catch (error) { console.error("[WhatsApp Vision] NVIDIA NIM indisponivel", error instanceof Error ? error.name : "erro"); return null; }
}

/** Private WA-AKG images are downloaded server-side and then sent as a data URL. */
export async function analyzeWhatsAppImage(input: { fileUrl?: string; mimeType?: string; question?: string }): Promise<VisionResult | null> {
  const media = await downloadWhatsAppMedia(input, "image"); if (!media) return null;
  const answer = await askNvidia([{ type: "text", text: input.question || "Analise esta imagem de forma objetiva." }, { type: "image_url", image_url: { url: dataUri(media.bytes, media.mime) } }]);
  if (!answer || typeof answer.description !== "string" || !answer.description.trim()) return null;
  return { description: answer.description.trim().slice(0, 1500), extractedText: typeof answer.extractedText === "string" ? answer.extractedText.slice(0, 1000) : undefined, confidence: Math.min(1, Math.max(0, Number(answer.confidence || 0.5))), paymentConfirmed: false, safety: parseSafety(answer.safety) };
}

async function extractVideoFrames(bytes: Uint8Array, mime: string) {
  const videoDir = await mkdtemp(join(tmpdir(), "iva-video-"));
  const source = join(videoDir, mime === "video/webm" ? "source.webm" : mime === "video/3gpp" ? "source.3gp" : "source.mp4");
  const frameCount = Math.min(4, Math.max(1, Number(process.env.WHATSAPP_VIDEO_FRAME_COUNT || 4)));
  const ffmpeg = process.env.WHATSAPP_VIDEO_FFMPEG_PATH || "ffmpeg";
  const ffprobe = process.env.WHATSAPP_VIDEO_FFPROBE_PATH || "ffprobe";
  try {
    await writeFile(source, bytes);
    const { stdout } = await execFile(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", source], { timeout: 15_000 });
    const duration = Number.parseFloat(stdout.trim());
    const maxDuration = Math.max(5, Number(process.env.WHATSAPP_VIDEO_MAX_DURATION_SECONDS || 120));
    if (!Number.isFinite(duration) || duration <= 0 || duration > maxDuration) return null;
    const moments = Array.from({ length: frameCount }, (_, index) => Math.max(0.1, Math.min(duration - 0.1, duration * ((index + 1) / (frameCount + 1)))));
    const files: string[] = [];
    for (const [index, moment] of moments.entries()) {
      const output = join(videoDir, `frame-${index}.jpg`);
      await execFile(ffmpeg, ["-hide_banner", "-loglevel", "error", "-ss", moment.toFixed(2), "-i", source, "-frames:v", "1", "-vf", "scale='min(1024,iw)':-2", "-q:v", "4", "-y", output], { timeout: 20_000 });
      files.push(output);
    }
    const frames = await Promise.all(files.map(async (file) => new Uint8Array(await readFile(file))));
    return frames.filter((frame) => frame.byteLength > 0);
  } catch (error) {
    console.error("[WhatsApp Vision] Nao foi possivel extrair quadros do video", error instanceof Error ? error.name : "erro");
    return null;
  } finally {
    await rm(videoDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Videos are sampled locally: Kimi receives JPEG frames, never a private WhatsApp URL. */
export async function analyzeWhatsAppVideo(input: { fileUrl?: string; mimeType?: string; question?: string }): Promise<VisionResult | null> {
  if (process.env.WHATSAPP_VIDEO_MODERATION_ENABLED !== "true") return null;
  const media = await downloadWhatsAppMedia(input, "video"); if (!media) return null;
  const frames = await extractVideoFrames(media.bytes, media.mime);
  if (!frames?.length) return { description: "Video recebido para revisao de seguranca.", paymentConfirmed: false, confidence: 0, safety: unavailableSafety() };
  const answer = await askNvidia([
    { type: "text", text: input.question || "Analise estes quadros de um video de forma objetiva." },
    ...frames.map((frame) => ({ type: "image_url", image_url: { url: dataUri(frame, "image/jpeg") } })),
  ]);
  if (!answer || typeof answer.description !== "string" || !answer.description.trim()) return { description: "Video recebido para revisao de seguranca.", paymentConfirmed: false, confidence: 0, safety: unavailableSafety() };
  return { description: answer.description.trim().slice(0, 1500), extractedText: typeof answer.extractedText === "string" ? answer.extractedText.slice(0, 1000) : undefined, confidence: Math.min(1, Math.max(0, Number(answer.confidence || 0.5))), paymentConfirmed: false, safety: parseSafety(answer.safety) };
}

export async function analyzeWhatsAppMedia(input: { fileUrl?: string; mimeType?: string; type?: string; question?: string }): Promise<VisionResult | null> {
  return String(input.type || "").toUpperCase() === "VIDEO" ? analyzeWhatsAppVideo(input) : analyzeWhatsAppImage(input);
}
