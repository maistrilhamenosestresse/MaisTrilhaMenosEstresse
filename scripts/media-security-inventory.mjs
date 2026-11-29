import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const policy = JSON.parse(await readFile(path.join(root, "config/security-media-policy.json"), "utf8"));
const approved = new Set(["logo.jpg", "hero-trilheira-mobile.png", "destino-cachoeiras-acurui.png", "destino-serra-do-cipo.png",
  "destino-pico-itacolomi.png", "relevo-organico-esquerda.png"].map((name) => `public/assets/${name}`));
const candidates = [...await walk(path.join(root, "public")), ...await walk(path.join(root, "src"))]
  .map((absolute) => ({ absolute, relative: path.relative(root, absolute).replaceAll("\\", "/") }))
  .filter(({ relative }) => /\.(?:jpe?g|png|webp|heic|mp4|mov)$/i.test(relative) && !relative.startsWith("public/models/") && !approved.has(relative));
const rows = [];
for (const item of candidates) {
  const bytes = await readFile(item.absolute);
  const rule = policy.rules.find((candidate) => item.relative.startsWith(candidate.prefix));
  const detectedType = detectType(bytes);
  rows.push({ path: item.relative, bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex"),
    detectedType, extensionMatchesSignature: signatureMatches(item.relative, detectedType),
    classification: rule?.classification || "unclassified", severity: rule?.severity || "failure", evidence: rule?.evidence || "Sem regra ou evidência documental." });
}
const summary = rows.reduce((result, row) => { const key = `${row.severity}:${row.classification}`; result[key] = (result[key] || 0) + 1; return result; }, {});
process.stdout.write(`${JSON.stringify({ generatedAt: new Date().toISOString(), total: rows.length, summary, files: rows }, null, 2)}\n`);

async function walk(directory) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return (await Promise.all(entries.map((entry) => { const target = path.join(directory, entry.name); return entry.isDirectory() ? walk(target) : [target]; }))).flat();
  } catch (error) { if (error?.code === "ENOENT") return []; throw error; }
}

function detectType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp") return "video/iso-bmff";
  return "unknown";
}
function signatureMatches(file, detected) {
  const extension = path.extname(file).toLowerCase();
  if ([".jpg", ".jpeg"].includes(extension)) return detected === "image/jpeg";
  if (extension === ".png") return detected === "image/png";
  if (extension === ".webp") return detected === "image/webp";
  if ([".mp4", ".mov", ".heic"].includes(extension)) return detected === "video/iso-bmff";
  return false;
}
