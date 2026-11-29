export type HomologationRecipient = { jid: string; firstName: string; consented: boolean; revoked: boolean; preference?: string; lastContactAt?: string | null };
export type HomologationPlan = { mode: "dry_run"; campaignId: string; recipients: Array<{ jid: string; text: string; idempotencyKey: string }>; excluded: Array<{ jid: string; reason: string }> };

export function buildHomologationPlan(input: { campaignId: string; trailTitle: string; discountPercent: number; checkoutBaseUrl: string; explicitAllowlist: string[]; maxRecipients: number; recipients: HomologationRecipient[]; now?: number }): HomologationPlan {
  if (!/^[0-9a-f-]{36}$/i.test(input.campaignId)) throw new Error("Campanha inválida");
  if (input.discountPercent < 0 || input.discountPercent > 20) throw new Error("Desconto fora do limite de homologação");
  if (input.maxRecipients < 1 || input.maxRecipients > 10) throw new Error("Limite de homologação inválido");
  const allow = new Set(input.explicitAllowlist);
  const recipients: HomologationPlan["recipients"] = []; const excluded: HomologationPlan["excluded"] = [];
  for (const person of input.recipients) {
    const reason = !allow.has(person.jid) ? "not_allowlisted" : !person.consented || person.revoked ? "no_consent" : recipients.length >= input.maxRecipients ? "limit" : "";
    if (reason) { excluded.push({ jid: person.jid, reason }); continue; }
    const preference = person.preference ? ` Como você comentou que gosta de ${person.preference}, achei que essa experiência pode combinar com você.` : "";
    recipients.push({ jid: person.jid, idempotencyKey: `campaign:${input.campaignId}:${person.jid}`, text: `Oi, ${person.firstName}! A Mais Trilha abriu uma condição autorizada para *${input.trailTitle}*.${preference} O desconto individual é de ${input.discountPercent}% e será validado no checkout oficial. Se não quiser receber ofertas, responda *PARAR*. ${input.checkoutBaseUrl}` });
  }
  return { mode: "dry_run", campaignId: input.campaignId, recipients, excluded };
}
