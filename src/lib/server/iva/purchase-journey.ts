export type PurchaseJourneySnapshot = {
  registered: boolean;
  profileComplete: boolean;
  responsibilitySigned: boolean;
  insuranceSigned: boolean;
  reservationStatus: string | null;
  paymentStatus: string | null;
};

export function describePurchaseJourney(snapshot: PurchaseJourneySnapshot) {
  if (!snapshot.registered) return { stage: "registration", text: "Seu cadastro ainda não foi localizado. O próximo passo é concluir o cadastro no site." };
  if (!snapshot.profileComplete) return { stage: "profile", text: "Seu cadastro existe, mas ainda faltam dados necessários para a reserva e o seguro. Complete-os no site para continuar." };
  if (!snapshot.responsibilitySigned || !snapshot.insuranceSigned) {
    const missing = [!snapshot.responsibilitySigned ? "termo de responsabilidade" : "", !snapshot.insuranceSigned ? "autorização do seguro" : ""].filter(Boolean).join(" e ");
    return { stage: "contracts", text: `Seu cadastro está completo. Falta assinar ${missing} no site.` };
  }
  if (!snapshot.reservationStatus) return { stage: "cart", text: "Cadastro e documentos estão em ordem. Agora escolha as vagas e avance pelo carrinho." };
  if (snapshot.reservationStatus === "cancelado") return { stage: "cancelled", text: "A reserva vinculada foi cancelada. Posso te enviar novamente o link da trilha se você quiser recomeçar." };
  if (snapshot.paymentStatus === "paid" || snapshot.reservationStatus === "pago") return { stage: "paid", text: "Pagamento confirmado pelo sistema oficial ✅ Sua compra está concluída." };
  if (snapshot.paymentStatus === "failed" || snapshot.paymentStatus === "expired" || snapshot.paymentStatus === "canceled") return { stage: "checkout_error", text: "O checkout não foi concluído. Nenhum pagamento foi confirmado; você pode retomar pelo link oficial da trilha." };
  return { stage: "checkout_pending", text: "Sua reserva está pendente. O pagamento só será confirmado depois da validação oficial do provedor." };
}
