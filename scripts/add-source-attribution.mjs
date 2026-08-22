/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { readdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";

const workspace = resolve(process.cwd());
const sourceRoots = ["src", "scripts", "infra", "tests"].map((path) => resolve(workspace, path));
const rootFiles = ["next.config.ts", "eslint.config.mjs", "postcss.config.mjs"]
  .map((path) => resolve(workspace, path));
const supportedExtensions = new Set([".ts", ".tsx", ".js", ".mjs", ".css", ".sql"]);
const ignoredDirectories = new Set(["node_modules", ".next", ".git", "output", "tmp"]);
const credit = "Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira.";

const files = [...rootFiles];
for (const root of sourceRoots) await collectFiles(root, files);

let changed = 0;
for (const file of files) {
  if (!supportedExtensions.has(extname(file).toLowerCase())) continue;
  const source = await readFile(file, "utf8");
  if (source.includes(credit)) continue;

  const extension = extname(file).toLowerCase();
  const comment = extension === ".sql"
    ? `-- ${credit}\n\n`
    : `/* ${credit} */\n\n`;
  await writeFile(file, `${comment}${source}`, "utf8");
  changed += 1;
}

console.log(`Cabeçalho de autoria conferido em ${files.length} arquivos; ${changed} atualizado(s).`);

async function collectFiles(directory, result) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue;
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) await collectFiles(absolute, result);
    else if (entry.isFile()) result.push(absolute);
  }
}
