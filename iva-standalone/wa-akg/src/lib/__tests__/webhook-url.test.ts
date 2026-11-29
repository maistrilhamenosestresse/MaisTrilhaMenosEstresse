import { test } from "node:test";
import assert from "node:assert/strict";
import { validateWebhookUrl } from "../webhook-url";

test("IVa development allowlist is exact and requires HMAC", async () => {
    const oldMode = process.env.NODE_ENV;
    const oldFlag = process.env.WA_AKG_LOCAL_IVA_WEBHOOK;
    const env = process.env as Record<string, string | undefined>;
    const target = "http://localhost:3100/api/webhooks/wa-akg";
    const secret = "a".repeat(32);
    try {
        env.NODE_ENV = "development";
        env.WA_AKG_LOCAL_IVA_WEBHOOK = "true";
        const good = await validateWebhookUrl(target, "MaisTrilhas2023", secret);
        assert.equal(good.valid, true);
        assert.equal(good.url?.hostname, "127.0.0.1");
        for (const url of [target + "?x=1", target + "/", "http://127.0.0.1:3100/api/webhooks/wa-akg", "http://localhost:3001/api", "https://localhost:3100/api/webhooks/wa-akg"]) {
            assert.equal((await validateWebhookUrl(url, "MaisTrilhas2023", secret)).valid, false);
        }
        assert.equal((await validateWebhookUrl(target, "other", secret)).valid, false);
        assert.equal((await validateWebhookUrl(target, null, secret)).valid, false);
        assert.equal((await validateWebhookUrl(target, "MaisTrilhas2023", "")).valid, false);
        env.WA_AKG_LOCAL_IVA_WEBHOOK = "false";
        assert.equal((await validateWebhookUrl(target, "MaisTrilhas2023", secret)).valid, false);
        env.WA_AKG_LOCAL_IVA_WEBHOOK = "true";
        env.NODE_ENV = "production";
        assert.equal((await validateWebhookUrl(target, "MaisTrilhas2023", secret)).valid, false);
    } finally {
        if (oldMode === undefined) delete env.NODE_ENV; else env.NODE_ENV = oldMode;
        if (oldFlag === undefined) delete env.WA_AKG_LOCAL_IVA_WEBHOOK; else env.WA_AKG_LOCAL_IVA_WEBHOOK = oldFlag;
    }
});
