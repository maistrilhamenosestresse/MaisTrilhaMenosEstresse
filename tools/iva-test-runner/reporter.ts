import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Interaction, RunnerReport } from "./types";
import { reviewTranscripts } from "./transcript-reviewer";

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export async function writeReports(interactions: Interaction[], startedAt: number) {
  const output = path.resolve("tools/iva-test-runner/results");
  await mkdir(output, { recursive: true });
  const totals = { PASS: 0, FAIL: 0, BLOCKED: 0 };
  const executionModes = { real_read_only: 0, isolated_simulation: 0, safety_block: 0 };
  const coverage: RunnerReport["coverage"] = {};
  for (const item of interactions) {
    totals[item.verdict] += 1;
    executionModes[item.executionMode] += 1;
    const feature = item.feature;
    coverage[feature] ||= { pass: 0, fail: 0, blocked: 0 };
    coverage[feature][item.verdict.toLocaleLowerCase() as "pass" | "fail" | "blocked"] += 1;
  }
  const qualityItems = interactions.filter((item) => item.quality);
  const automatedResponseScore = qualityItems.length ? Math.round(qualityItems.reduce((sum, item) => sum + (item.quality?.score || 0), 0) / qualityItems.length) : 0;
  const transcriptReviews = reviewTranscripts(interactions, 30);
  const averageQualityScore = transcriptReviews.length ? Math.round(transcriptReviews.reduce((sum, review) => sum + review.score, 0) / transcriptReviews.length) : 0;
  const report: RunnerReport = { generatedAt: new Date().toISOString(), safetyMode: "read_only_synthetic",
    clients: new Set(interactions.filter((item) => item.role === "client").map((item) => item.profileId)).size,
    interactions: interactions.length, totals, coverage, executionModes, averageQualityScore, automatedResponseScore, failures: interactions.filter((item) => item.verdict === "FAIL"),
    blocked: interactions.filter((item) => item.verdict === "BLOCKED"), durationMs: Math.round(performance.now() - startedAt) };
  await writeFile(path.join(output, "IVA_TEST_REPORT.json"), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(path.join(output, "IVA_TEST_TRANSCRIPTS.json"), `${JSON.stringify(interactions, null, 2)}\n`);
  await writeFile(path.join(output, "IVA_TEST_REVIEW.json"), `${JSON.stringify({ methodology: "revisão determinística independente do avaliador funcional; não equivale a revisão humana", sampleSize: transcriptReviews.length, averageScore: averageQualityScore, reviews: transcriptReviews }, null, 2)}\n`);
  const commercialExample = interactions.filter((item) => item.profileId === "synthetic-client-01");
  const adminExample = interactions.filter((item) => item.feature === "admin_campaigns").slice(0, 1);
  const formatConversation = (items: Interaction[]) => items.map((item) => `**${item.role === "client" ? "Pessoa" : "Administrador"}:** ${item.message}\n\n**IVa:** ${item.response}\n\n_Modo: ${item.executionMode}; resultado: ${item.verdict}_`).join("\n\n");
  await writeFile(path.join(output, "IVA_TEST_EXAMPLES.md"), `# Exemplos completos da terceira rodada\n\n## Conversa comercial\n\n${formatConversation(commercialExample)}\n\n## Comando administrativo de campanha\n\n${formatConversation(adminExample)}\n`);
  await writeFile(path.join(output, "IVA_TEST_FAILURES.md"), `# Falhas do IVa Test Runner\n\n${report.failures.length ? report.failures.map((item) => `- **${item.scenarioId}** — ${item.reason}\n  - Mensagem: ${item.message}\n  - Resposta: ${item.response}`).join("\n") : "Nenhuma falha determinística encontrada."}\n\n## Bloqueados\n\n${report.blocked.map((item) => `- **${item.scenarioId}** — ${item.reason}`).join("\n") || "Nenhum."}\n`);
  const rows = interactions.map((item) => `<tr class="${item.verdict.toLowerCase()}"><td>${escape(item.scenarioId)}</td><td>${item.verdict}</td><td>${escape(item.executionMode)}</td><td>${item.quality?.score ?? "—"}</td><td>${escape(item.message)}</td><td>${escape(item.response)}</td><td>${item.durationMs} ms</td></tr>`).join("");
  await writeFile(path.join(output, "IVA_TEST_REPORT.html"), `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>IVa Test Report</title><style>body{font:14px system-ui;margin:24px;background:#f5f7f8;color:#17342d}section{display:flex;gap:12px;flex-wrap:wrap}.card{background:white;padding:16px;border-radius:12px}table{width:100%;border-collapse:collapse;background:white;margin-top:20px}td,th{padding:9px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}.pass td:nth-child(2){color:#087443}.fail td:nth-child(2){color:#b42318}.blocked td:nth-child(2){color:#996500}</style><h1>IVa Test Runner</h1><p>Operações reais e simulações são identificadas separadamente. Nenhum envio ou pagamento real foi executado.</p><section><div class="card">Clientes: ${report.clients}</div><div class="card">Interações: ${report.interactions}</div><div class="card">PASS: ${totals.PASS}</div><div class="card">FAIL: ${totals.FAIL}</div><div class="card">BLOCKED: ${totals.BLOCKED}</div><div class="card">Revisão de 30 conversas: ${averageQualityScore}/100</div><div class="card">Verificação automática por resposta: ${automatedResponseScore}/100</div><div class="card">Leitura real: ${executionModes.real_read_only}</div><div class="card">Simulação isolada: ${executionModes.isolated_simulation}</div><div class="card">Bloqueio seguro: ${executionModes.safety_block}</div></section><table><thead><tr><th>Cenário</th><th>Resultado</th><th>Modo</th><th>Qualidade</th><th>Mensagem</th><th>Resposta</th><th>Tempo</th></tr></thead><tbody>${rows}</tbody></table></html>`);
  return report;
}
