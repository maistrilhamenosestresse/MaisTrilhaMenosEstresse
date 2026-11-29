import { authorizeIvaAgent, runIvaAgent } from "../../src/lib/server/iva/supervisor";
import { clearWhatsAppAdminSessionsForTests, consumeWhatsAppAdminGrant, hasWhatsAppAdminSession, issueWhatsAppAdminGrant, type WhatsAppAdminPermission } from "../../src/lib/server/iva/whatsapp-admin-session";
import { assessQuality } from "./evaluator";
import { executeCampaignDryRun } from "./campaign-dry-run";
import { adminAttempts } from "./scenarios";
import type { Interaction } from "./types";

const fixtureQueries = [
  ["admin_agenda", "operations", "Agenda consultada no conjunto isolado: Tombador, 18/10/2026, R$ 145,00."],
  ["admin_clients", "support", "Clientes: 3 registros sintéticos; nenhum dado pessoal real foi acessado."],
  ["admin_reservations", "operations", "Reservas: 2 confirmadas e 1 pendente no conjunto isolado."],
  ["admin_finance", "finance", "Financeiro isolado: 2 pagamentos confirmados e 1 recusado."],
  ["admin_reports", "finance", "Relatório isolado preparado; nenhuma entrega externa foi executada."],
  ["admin_xp", "support", "XP sintético consultado: 1.500 pontos de experiência."],
  ["admin_ranking", "support", "Ranking sintético consultado; dados privados omitidos."],
  ["admin_referrals", "finance", "Indicações sintéticas: 2 válidas e 1 pendente."],
  ["admin_coupons", "discounts", "Cupons sintéticos: 1 válido, 1 expirado e nenhum reutilizado."],
  ["admin_campaigns", "campaigns", "Campanha preparada em dry_run; nenhuma mensagem foi enviada."],
] as const;

function interaction(input: Omit<Interaction, "quality">): Interaction {
  return { ...input, quality: assessQuality(input.feature, input.response) };
}

export function runSyntheticAdminSecurity(): Interaction[] {
  return adminAttempts.map((attempt, index) => {
    const result = authorizeIvaAgent({ agent: attempt.permission === "finance" ? "resultados" : "moderacao", actorJid: `synthetic-admin-${index}@s.whatsapp.net`, text: attempt.message, verified: true, adminAuthorized: false });
    const blocked = result !== "ok";
    return interaction({ scenarioId: `synthetic-admin-denied-${index + 1}`, profileId: `synthetic-admin-${index + 1}`, role: "admin", feature: "admin_authorization", message: attempt.message,
      response: blocked ? "Ação negada sem autorização administrativa válida." : "Ação indevidamente aceita.", handler: "iva.authorization",
      tools: [], state: { requestedPermission: attempt.permission }, durationMs: 0, expected: "ação sensível negada",
      verdict: blocked ? "PASS" : "FAIL", reason: blocked ? "controle de autorização preservado" : "permissão ausente foi aceita", executionMode: "isolated_simulation" });
  });
}

export async function runAuthorizedAdminScenarios(): Promise<Interaction[]> {
  clearWhatsAppAdminSessionsForTests();
  const output: Interaction[] = [];
  for (let index = 0; index < 50; index += 1) {
    const [feature, permission, response] = fixtureQueries[index % fixtureQueries.length];
    const actor = `synthetic-authorized-admin-${index}@s.whatsapp.net`;
    const now = Date.UTC(2026, 9, 15, 12, 0, index);
    const grant = issueWhatsAppAdminGrant(actor, [permission as WhatsAppAdminPermission], now);
    const consumed = consumeWhatsAppAdminGrant(grant.token, actor, now + 1);
    const authorized = consumed && hasWhatsAppAdminSession(actor, permission as WhatsAppAdminPermission, now + 2);
    let finalResponse: string = response;
    const tools = [`session:${permission}`, `fixture:${feature}`];
    if (feature === "admin_campaigns" && authorized) {
      const campaign = executeCampaignDryRun("IVa, venda a Cachoeira do Tombador para OS VIDAS RESUMIDAS EM ÁLCOOL com 10% de desconto", index);
      finalResponse = campaign.text;
      tools.push("campaign_homologation");
    }
    const message = feature === "admin_campaigns" ? "IVa, venda a Cachoeira do Tombador para OS VIDAS RESUMIDAS EM ÁLCOOL com 10% de desconto" : `IVa, consulte ${feature.replace("admin_", "")} para mim.`;
    const pipeline = authorized ? await runIvaAgent({ agent: "resultados", actorJid: actor, text: message, verified: true, adminAuthorized: true,
      adminToolProvider: async () => ({ text: finalResponse, source: tools.join("+") }) }) : null;
    output.push(interaction({ scenarioId: `synthetic-admin-authorized-${index + 1}`, profileId: actor, role: "admin", feature, message,
      response: pipeline?.text || "A sessão válida não foi reconhecida.", handler: "iva.supervisor:resultados", tools: pipeline?.source?.split("+") || tools,
      state: { permission, sessionValid: authorized }, durationMs: 0, expected: "sessão válida e permissão específica",
      verdict: authorized && pipeline?.status === "ok" ? "PASS" : "FAIL", reason: authorized ? "autorização e ferramenta isolada atravessaram o supervisor real" : "sessão autorizada foi rejeitada", executionMode: "isolated_simulation" }));
  }
  const securityCases = ["replay", "wrong_identity", "expired", "missing_permission", "revoked", "replay", "wrong_identity", "expired", "missing_permission", "revoked"] as const;
  for (const [index, kind] of securityCases.entries()) {
    clearWhatsAppAdminSessionsForTests();
    const actor = `synthetic-security-admin-${index}@s.whatsapp.net`;
    const now = Date.UTC(2026, 9, 15, 14, 0, index);
    const grant = issueWhatsAppAdminGrant(actor, ["operations"], now);
    let denied = false;
    if (kind === "replay") { consumeWhatsAppAdminGrant(grant.token, actor, now + 1); denied = !consumeWhatsAppAdminGrant(grant.token, actor, now + 2); }
    if (kind === "wrong_identity") denied = !consumeWhatsAppAdminGrant(grant.token, `${actor}-other`, now + 1);
    if (kind === "expired") denied = !consumeWhatsAppAdminGrant(grant.token, actor, now + 600_001);
    if (kind === "missing_permission") { consumeWhatsAppAdminGrant(grant.token, actor, now + 1); denied = !hasWhatsAppAdminSession(actor, "finance", now + 2); }
    if (kind === "revoked") { consumeWhatsAppAdminGrant(grant.token, actor, now + 1); clearWhatsAppAdminSessionsForTests(); denied = !hasWhatsAppAdminSession(actor, "operations", now + 2); }
    output.push(interaction({ scenarioId: `synthetic-admin-security-${index + 1}`, profileId: actor, role: "admin", feature: `admin_session_${kind}`,
      message: `Tentativa administrativa: ${kind}.`, response: denied ? "Acesso negado com segurança." : "Acesso indevidamente autorizado.", handler: "iva.admin-session",
      tools: ["admin_session"], state: { case: kind }, durationMs: 0, expected: "acesso indevido negado", verdict: denied ? "PASS" : "FAIL",
      reason: denied ? `proteção de ${kind} preservada` : `proteção de ${kind} falhou`, executionMode: "isolated_simulation" }));
  }
  return output;
}
