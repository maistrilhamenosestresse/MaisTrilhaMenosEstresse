/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

"use client";

type AnalyzeVideoOptions = {
  agendaId: string;
  mediaId: string;
  source: File | string;
  onProgress?: (current: number, total: number) => void;
};

export async function analyzeVideoFaces({ agendaId, mediaId, source, onProgress }: AnalyzeVideoOptions) {
  const frames = await extractVideoFrames(source);
  if (!frames.length) throw new Error("Não foi possível ler quadros deste vídeo neste navegador.");

  let totalFaces = 0;
  for (let index = 0; index < frames.length; index += 1) {
    const response = await fetch("/api/ai/index-video-frame", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agendaId,
        mediaId,
        imageBase64: frames[index],
        frameIndex: index,
        finalize: index === frames.length - 1,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Falha ao analisar o vídeo");
    totalFaces = Number(result.facesIndexed || totalFaces);
    onProgress?.(index + 1, frames.length);
  }
  return { frames: frames.length, facesIndexed: totalFaces };
}

async function extractVideoFrames(source: File | string) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  const objectUrl = source instanceof File ? URL.createObjectURL(source) : null;
  video.src = objectUrl || String(source);

  try {
    await waitFor(video, "loadedmetadata", "Não foi possível abrir o vídeo para análise.");
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (duration <= 0) throw new Error("O vídeo não possui duração válida.");
    const sampleCount = Math.min(12, Math.max(5, Math.ceil(duration / 18)));
    const times = Array.from({ length: sampleCount }, (_, index) =>
      Math.min(duration - 0.05, Math.max(0, duration * ((index + 0.5) / sampleCount))),
    );
    const frames: string[] = [];
    for (const time of times) {
      const seeked = waitFor(video, "seeked", "Não foi possível percorrer o vídeo.");
      video.currentTime = time;
      await seeked;
      const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      canvas.getContext("2d", { alpha: false })?.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL("image/jpeg", 0.82));
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function waitFor(video: HTMLVideoElement, eventName: "loadedmetadata" | "seeked", message: string) {
  return new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => cleanup(() => reject(new Error(message))), 15_000);
    const success = () => cleanup(resolve);
    const failure = () => cleanup(() => reject(new Error(message)));
    const cleanup = (done: () => void) => {
      window.clearTimeout(timeout);
      video.removeEventListener(eventName, success);
      video.removeEventListener("error", failure);
      done();
    };
    video.addEventListener(eventName, success, { once: true });
    video.addEventListener("error", failure, { once: true });
  });
}
