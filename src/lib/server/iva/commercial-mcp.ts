import "server-only";
import { findSellableTrail, listOwnInterests, recordInboundInterest } from "./commercial";
import { ownLoyaltySnapshot, ownPostSaleReservations, ownReferralCode } from "./commercial-agent-data";

export type CommercialMcpContext = { verifiedActorJid: string; privateChannel: boolean };
export type CommercialToolName = "commercial.find_trail" | "commercial.my_funnel" | "commercial.record_interest" |
  "commercial.my_reservations" | "commercial.my_loyalty";
function text(value: unknown, field: string) { if (typeof value !== "string" || !value.trim()) throw new Error(`${field} inválido`); return value.trim(); }
export async function callIvaCommercialTool(context: CommercialMcpContext, call: { name: CommercialToolName; arguments: Record<string, unknown> }) {
  if (!context.privateChannel) throw new Error("Ferramentas comerciais pessoais disponíveis apenas no privado");
  const jid = context.verifiedActorJid;
  switch (call.name) {
    case "commercial.find_trail": return findSellableTrail(text(call.arguments.query, "Consulta"));
    case "commercial.my_funnel": return listOwnInterests(jid);
    case "commercial.record_interest": {
      const agendaId = text(call.arguments.agendaId, "Trilha");
      const consent = call.arguments.followupConsent;
      if (consent !== undefined && typeof consent !== "boolean") throw new Error("Consentimento inválido");
      return { id: await recordInboundInterest(jid, agendaId, consent === true) };
    }
    case "commercial.my_reservations": return ownPostSaleReservations(jid);
    case "commercial.my_loyalty": return { loyalty: await ownLoyaltySnapshot(jid), referralCode: await ownReferralCode(jid) };
    default: throw new Error("Ferramenta indisponível");
  }
}
