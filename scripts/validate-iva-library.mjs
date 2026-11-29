import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const directory = path.join(root, "src", "lib", "iva_biblioteca_v1");
const required = ["README.md", "manifest.json", "intents.json", "glossary.json", "utterances.jsonl", "dialogues.jsonl", "policies.json", "sticker_catalog.json"];
const errors = [];
const warnings = [];

for (const name of required) if (!existsSync(path.join(directory, name))) errors.push(`Arquivo ausente: ${name}`);
if (errors.length) finish();

const manifest = json("manifest.json");
const intents = json("intents.json");
const policies = json("policies.json");
const stickers = json("sticker_catalog.json");
const utterances = jsonl("utterances.jsonl");
const dialogues = jsonl("dialogues.jsonl");
const intentIds = new Set(intents.map((item) => item.intent));

if (intents.length !== manifest.intents) errors.push(`Manifesto declara ${manifest.intents} intenções, arquivo contém ${intents.length}`);
if (utterances.length !== manifest.utterances) errors.push(`Manifesto declara ${manifest.utterances} enunciados, arquivo contém ${utterances.length}`);
if (dialogues.length !== manifest.dialogues) errors.push(`Manifesto declara ${manifest.dialogues} diálogos, arquivo contém ${dialogues.length}`);
for (const item of utterances) if (!intentIds.has(item.intent)) errors.push(`Enunciado ${item.id} usa intenção inexistente: ${item.intent}`);
for (const item of dialogues) if (!intentIds.has(item.intent)) errors.push(`Diálogo ${item.id} usa intenção inexistente: ${item.intent}`);

const normalized = (value) => String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const duplicateCount = utterances.length - new Set(utterances.map((item) => normalized(item.text))).size;
if (duplicateCount) warnings.push(`${duplicateCount} enunciados duplicados após normalização`);

const contradictoryDialogs = dialogues.filter((dialogue) => {
  const participant = dialogue.messages?.find((message) => message.role === "participant")?.content || "";
  const direct = /\b(iva|assistente|assistente virtual)\b/i.test(normalized(participant));
  return direct && ["IGNORE", "WAIT_300S"].includes(dialogue.expected_action);
});
if (contradictoryDialogs.length) warnings.push(`${contradictoryDialogs.length} diálogos sintéticos contradizem chamada direta; ficam fora da suíte confiável`);
const validAdminMentions = dialogues.filter((dialogue) => {
  const participant = normalized(dialogue.messages?.find((message) => message.role === "participant")?.content || "");
  const namesAdmin = /\b(nivea|nivia|wellington|adm|admin|equipe|organizador|organizadores)\b/.test(participant);
  const callsIva = /\b(iva|assistente|assistente virtual)\b/.test(participant);
  return dialogue.scenario === "admin_mention" && namesAdmin && !callsIva && dialogue.expected_action === "WAIT_300S";
});
if (!validAdminMentions.length) warnings.push("Nenhum diálogo admin_mention cita de fato um administrador sem chamar a IVa; use os testes manuais de roteamento para esse fluxo");

for (const sticker of stickers) {
  if (!sticker.enabled) continue;
  if (!sticker.file_path?.startsWith("/assets/Figurinhas-Ia/") || sticker.file_path.includes("..")) {
    errors.push(`Caminho inseguro no sticker ${sticker.sticker_id}`); continue;
  }
  const absolute = path.join(root, "public", ...sticker.file_path.split("/").filter(Boolean));
  if (!existsSync(absolute)) errors.push(`Arquivo não encontrado para ${sticker.sticker_id}: ${sticker.file_path}`);
}

if (policies.mode !== "balanced" || policies.admin_wait_seconds !== 300) errors.push("A política precisa permanecer balanced com espera de 300 segundos");
if (policies.personal_data !== "private_authenticated_channel_only") errors.push("Política de dados pessoais insegura");
for (const intent of intents.filter((item) => item.admin_only)) {
  if (!intent.requires_auth || intent.data_source !== "admin_private") errors.push(`Intenção administrativa sem proteção: ${intent.intent}`);
}

finish();

function json(name) { return JSON.parse(readFileSync(path.join(directory, name), "utf8")); }
function jsonl(name) {
  return readFileSync(path.join(directory, name), "utf8").split(/\r?\n/).filter(Boolean).map((line, index) => {
    try { return JSON.parse(line); } catch (error) { errors.push(`${name}:${index + 1} inválido: ${error.message}`); return {}; }
  });
}
function finish() {
  process.stdout.write(`${JSON.stringify({ ok: errors.length === 0, errors, warnings }, null, 2)}\n`);
  if (errors.length) process.exitCode = 1;
}
