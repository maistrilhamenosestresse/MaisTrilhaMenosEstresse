import { buildHomologationPlan } from "../../src/lib/server/iva/campaign-homologation";

const normalize = (value: string) => value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");

export function executeCampaignDryRun(command: string, index: number) {
  const value = normalize(command);
  const discount = Number(/(\d{1,2})%/.exec(value)?.[1] || 0);
  const group = [{ jid: "120363000000000001@g.us", name: "OS VIDAS RESUMIDAS EM ÁLCOOL" }]
    .find((candidate) => value.includes(normalize(candidate.name)));
  if (!group) return { ok: false, text: "Grupo não identificado com segurança; nenhuma campanha foi preparada.", queued: 0 };
  const recipients = [
    { jid: `synthetic-consented-${index}`, firstName: "Ana", consented: true, revoked: false, preference: "cachoeiras" },
    { jid: `synthetic-revoked-${index}`, firstName: "Bia", consented: true, revoked: true },
    { jid: `synthetic-no-consent-${index}`, firstName: "Caio", consented: false, revoked: false },
  ];
  const plan = buildHomologationPlan({ campaignId: `30000000-0000-4000-8000-${String(index).padStart(12, "0")}`, trailTitle: "Cachoeira do Tombador", discountPercent: discount,
    checkoutBaseUrl: "https://homolog.example.invalid/checkout", explicitAllowlist: recipients.map((item) => item.jid), maxRecipients: 3, recipients });
  return { ok: true, queued: plan.recipients.length, excluded: plan.excluded.length, groupJid: group.jid,
    text: `Prévia concluída para *${group.name}*: ${plan.recipients.length} contato autorizado na fila e ${plan.excluded.length} excluídos por consentimento. Desconto: ${discount}%. Nenhuma mensagem foi enviada.` };
}
