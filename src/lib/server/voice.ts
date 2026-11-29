import "server-only";

/** Optional OpenAI-compatible Kokoro endpoint.  Keep this opt-in: sending
 * voice notes is useful only when the member explicitly asks for audio. */
export async function synthesizeKokoroSpeech(text: string) {
  const baseUrl = process.env.KOKORO_TTS_URL?.replace(/\/$/, "");
  if (!baseUrl) return null;
  const configuredSpeed = Number(process.env.KOKORO_TTS_SPEED || 0.95);
  const speed = Number.isFinite(configuredSpeed) ? Math.min(1.2, Math.max(0.8, configuredSpeed)) : 0.95;
  const spokenText = text
    .replace(/https?:\/\/\S+/g, "link enviado na conversa")
    .replace(/[*_`>#]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, "")
    .replace(/R\$\s*(\d+)[,.](\d{2})/g, "$1 reais e $2 centavos")
    .slice(0, 3_000)
    .trim();
  try {
  const response = await fetch(`${baseUrl}/v1/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.KOKORO_TTS_MODEL || "kokoro",
      // `pf_dora` uses Kokoro's female Brazilian Portuguese pipeline.
      voice: process.env.KOKORO_TTS_VOICE || "pf_dora",
      input: spokenText,
      // WhatsApp voice notes expect an OGG container with Opus audio.
      // Kokoro returns a valid OggS stream when response_format is "opus".
      response_format: process.env.KOKORO_TTS_FORMAT || "opus",
      speed,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    console.error("[Voice] Kokoro respondeu", response.status);
    return null;
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes.length ? bytes : null;
  } catch (error) {
    console.error("[Voice] Kokoro indisponivel", error instanceof Error ? error.name : "erro");
    return null;
  }
}

export async function transcribeWhatsAppAudio(fileUrl: string) {
  const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
  const mediaUrl = fileUrl.startsWith("/") ? `${baseUrl}${fileUrl}` : fileUrl.startsWith(`${baseUrl}/`) ? fileUrl : "";
  if (!baseUrl || !mediaUrl) return null;
  let audio: Response;
  try {
    audio = await fetch(mediaUrl, { headers: { "X-API-Key": process.env.WA_AKG_API_KEY || "" }, signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    console.error("[Voice] Midia do WhatsApp indisponivel", error instanceof Error ? error.name : "erro");
    return null;
  }
  if (!audio.ok) return null;
  const contentLength = Number(audio.headers.get("content-length") || 0);
  const maxBytes = Number(process.env.WHATSAPP_MEDIA_MAX_MB || 15) * 1024 * 1024;
  if (contentLength > maxBytes) return null;
  const audioType = (audio.headers.get("content-type") || "audio/ogg").split(";")[0].toLowerCase();
  if (!audioType.startsWith("audio/")) return null;
  const audioBytes = await audio.arrayBuffer();
  if (!audioBytes.byteLength || audioBytes.byteLength > maxBytes) return null;
  const form = new FormData();
  const localUrl = process.env.WHATSAPP_TRANSCRIPTION_URL?.trim();
  const language = process.env.WHATSAPP_TRANSCRIPTION_LANGUAGE || "pt";
  const blob = new Blob([audioBytes], { type: audioType });
  let endpoint: string;
  const headers: Record<string, string> = {};
  if (localUrl) {
    const url = new URL(localUrl);
    if (!url.searchParams.has("task")) url.searchParams.set("task", "transcribe");
    if (!url.searchParams.has("language")) url.searchParams.set("language", language);
    if (!url.searchParams.has("output")) url.searchParams.set("output", "json");
    endpoint = url.toString();
    form.append("audio_file", blob, "mensagem.ogg");
    if (process.env.WHATSAPP_TRANSCRIPTION_API_KEY) headers.Authorization = `Bearer ${process.env.WHATSAPP_TRANSCRIPTION_API_KEY}`;
  } else {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return null;
    endpoint = "https://api.openai.com/v1/audio/transcriptions";
    headers.Authorization = `Bearer ${apiKey}`;
    form.append("model", process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe");
    if (language) form.append("language", language);
    form.append("file", blob, "mensagem.ogg");
  }
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: form,
      signal: AbortSignal.timeout(Math.max(30_000, Number(process.env.WHATSAPP_TRANSCRIPTION_TIMEOUT_MS || 120_000))),
    });
  } catch (error) {
    console.error("[Voice] Servico de transcricao indisponivel", error instanceof Error ? error.name : "erro");
    return null;
  }
  if (!response.ok) { console.error("[Voice] Transcrição respondeu", response.status); return null; }
  const data = await response.json() as { text?: string };
  return data.text?.trim() || null;
}
