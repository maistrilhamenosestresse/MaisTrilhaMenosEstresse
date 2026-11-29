import { createReadStream, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { resolve } from "node:path";

const root = resolve("src/lib/Biblioteca_IVa_2");
const required = ["README.md", "parameters.json", "stats.json", "user_cases_review.json", "context_dialogues_64000.jsonl", "context_utterances_80000.jsonl"];
for (const name of required) if (!existsSync(resolve(root, name))) throw new Error(`Biblioteca IVa 2 incompleta: ${name}`);

const parameters = JSON.parse(readFileSync(resolve(root, "parameters.json"), "utf8"));
const stats = JSON.parse(readFileSync(resolve(root, "stats.json"), "utf8"));
if (parameters.wait_seconds !== 300 || parameters.event_driven_monitoring !== true || parameters.guardrails?.never_auto_lock_from_single_keyword !== true) {
  throw new Error("Parametros IVa 2 invalidos: modo equilibrado/event-driven nao encontrado.");
}

async function validateJsonl(name, expectedMinimum) {
  let count = 0;
  const input = createReadStream(resolve(root, name), { encoding: "utf8" });
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    JSON.parse(line);
    count += 1;
  }
  if (count < expectedMinimum) throw new Error(`${name}: esperava ao menos ${expectedMinimum} registros, encontrei ${count}.`);
  return count;
}

const dialogues = await validateJsonl("context_dialogues_64000.jsonl", 64_000);
const utterances = await validateJsonl("context_utterances_80000.jsonl", 80_000);
console.log(JSON.stringify({ ok: true, mode: parameters.mode, waitSeconds: parameters.wait_seconds, eventDriven: parameters.event_driven_monitoring, dialogues, utterances, documented: stats }, null, 2));
