import { validateSafeUrl } from "./security";

// Exact local development integration only. Never accepts arbitrary local destinations.
const LOCAL_IVA_URL = "http://localhost:3100/api/webhooks/wa-akg";
const LOOPBACK_IVA_URL = "http://127.0.0.1:3100/api/webhooks/wa-akg";
const IVA_SESSION = "MaisTrilhas2023";

export async function validateWebhookUrl(
    url: string,
    sessionId: string | null | undefined,
    secret: string | null | undefined
) {
    if (process.env.NODE_ENV === "development" &&
        process.env.WA_AKG_LOCAL_IVA_WEBHOOK === "true" &&
        sessionId === IVA_SESSION && url === LOCAL_IVA_URL) {
        if (typeof secret !== "string" || secret.trim().length < 32) {
            return { valid: false, error: "Local IVa webhook requires a strong HMAC secret" };
        }
        return { valid: true, url: new URL(LOOPBACK_IVA_URL) };
    }
    return validateSafeUrl(url, { allowHttp: false });
}
