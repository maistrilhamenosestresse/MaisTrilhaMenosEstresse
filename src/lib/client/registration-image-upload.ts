/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

type RegistrationUploadFolder = "cadastro-docs" | "registration-signatures";

type RegistrationUploadResult = {
  publicUrl: string;
  key: string;
};

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

/**
 * Converte uma assinatura data URL em Blob sem usar fetch(data:...).
 * O Safari pode interromper esse tipo de fetch com o erro genérico "Load failed".
 */
export function dataUrlToBlob(dataUrl: string) {
  const separator = dataUrl.indexOf(",");
  if (separator < 0 || !dataUrl.startsWith("data:")) {
    throw new Error("Assinatura inválida. Limpe o quadro e assine novamente.");
  }

  const metadata = dataUrl.slice(5, separator);
  const encoded = dataUrl.slice(separator + 1);
  const mimeType = metadata.split(";")[0] || "application/octet-stream";
  const isBase64 = metadata.split(";").includes("base64");

  try {
    const binary = isBase64 ? atob(encoded) : decodeURIComponent(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    throw new Error("Não foi possível preparar a assinatura. Limpe o quadro e assine novamente.");
  }
}

/**
 * Envia documentos pequenos do cadastro pelo servidor e repete apenas falhas
 * transitórias. O mesmo uploadId é reutilizado para não criar arquivos órfãos.
 */
export async function uploadRegistrationImage({
  blob,
  fileName,
  folder,
}: {
  blob: Blob;
  fileName: string;
  folder: RegistrationUploadFolder;
}): Promise<RegistrationUploadResult> {
  const uploadId = createUploadId();
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 45_000);

    try {
      const formData = new FormData();
      formData.append("folder", folder);
      formData.append("uploadId", uploadId);
      formData.append("file", new File([blob], fileName, { type: blob.type }));

      const response = await fetch("/api/upload/image", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const result = await readJsonResponse(response);

      if (response.ok && typeof result.publicUrl === "string" && result.publicUrl) {
        return {
          publicUrl: result.publicUrl,
          key: String(result.key || ""),
        };
      }

      const message = typeof result.error === "string"
        ? result.error
        : "Falha ao enviar o documento para a AWS.";

      if (!RETRYABLE_STATUS.has(response.status) || attempt === 2) {
        throw new Error(message);
      }
      lastError = new Error(message);
    } catch (error) {
      lastError = error;
      if (!isTransientNetworkError(error) || attempt === 2) {
        if (error instanceof Error && !isTransientNetworkError(error)) throw error;
        break;
      }
    } finally {
      window.clearTimeout(timeout);
    }

    await wait(700 * (attempt + 1));
  }

  console.error("Falha transitória no upload do cadastro:", lastError);
  throw new Error(
    "A conexão oscilou durante o envio. Seus dados continuam preenchidos; confira a internet e toque em Confirmar novamente.",
  );
}

/**
 * A conclusão por convite é idempotente no servidor. Assim, se a resposta se
 * perder no celular, o navegador pode consultar novamente sem duplicar dados.
 */
export async function completeDependentRegistration(payload: Record<string, unknown>) {
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 45_000);

    try {
      const response = await fetch("/api/clients/dependent-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const result = await readJsonResponse(response);

      if (response.ok || !RETRYABLE_STATUS.has(response.status) || attempt === 2) {
        return { response, result };
      }
      lastError = new Error(String(result.error || "Falha temporária ao concluir cadastro"));
    } catch (error) {
      lastError = error;
      if (!isTransientNetworkError(error) || attempt === 2) break;
    } finally {
      window.clearTimeout(timeout);
    }

    await wait(700 * (attempt + 1));
  }

  console.error("Falha transitória ao concluir cadastro por convite:", lastError);
  throw new Error(
    "A conexão oscilou ao concluir o cadastro. Seus dados continuam preenchidos; aguarde alguns segundos e toque em Confirmar novamente.",
  );
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function isTransientNetworkError(error: unknown) {
  if (error instanceof DOMException && error.name === "AbortError") return true;
  if (!(error instanceof TypeError)) return false;
  const message = error.message.toLowerCase();
  return message.includes("load failed")
    || message.includes("failed to fetch")
    || message.includes("network")
    || message.includes("fetch");
}

function createUploadId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

function wait(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
