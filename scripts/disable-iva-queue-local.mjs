import { readFile, writeFile } from "node:fs/promises";
const file = ".env.local";
const original = await readFile(file, "utf8");
const next = original.match(/^IVA_PERSISTENT_QUEUE_ENABLED=/m)
  ? original.replace(/^IVA_PERSISTENT_QUEUE_ENABLED=.*$/m, "IVA_PERSISTENT_QUEUE_ENABLED=false")
  : `${original.trimEnd()}\nIVA_PERSISTENT_QUEUE_ENABLED=false\n`;
await writeFile(file, next, "utf8");
process.stdout.write("Fila persistente desligada; fluxo direto preservado.\n");
