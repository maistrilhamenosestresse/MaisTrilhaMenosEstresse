export type PendingInput = "phone" | "email" | "quantity" | "date" | "confirmation";

export type PendingInputResolution = {
  handled: boolean;
  valid?: boolean;
  value?: string | number | boolean;
  message?: string;
  clear?: boolean;
};

const digits = (value: string) => value.replace(/\D/g, "");

export function resolvePendingInput(text: string, pending: unknown): PendingInputResolution {
  if (!["phone", "email", "quantity", "date", "confirmation"].includes(String(pending))) return { handled: false };
  const field = pending as PendingInput;
  const input = text.trim();
  if (field === "phone") {
    const phone = digits(input);
    return phone.length >= 10 && phone.length <= 13
      ? { handled: true, valid: true, message: "Certo. Vou usar com segurança o número desta própria conversa; não preciso que você o envie novamente.", clear: true }
      : { handled: true, valid: false, message: "Esse telefone não parece completo. Você pode informar DDD e número, ou pedir para usar o número deste WhatsApp." };
  }
  if (field === "email") {
    const email = input.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? { handled: true, valid: true, value: email, message: "E-mail recebido. Vou usá-lo somente nesta etapa do atendimento.", clear: true }
      : { handled: true, valid: false, message: "Esse e-mail parece incompleto. Confira e envie novamente, por favor." };
  }
  if (field === "quantity") {
    const quantity = Number(/\d{1,2}/.exec(input)?.[0]);
    return Number.isInteger(quantity) && quantity > 0 && quantity <= 20
      ? { handled: true, valid: true, value: quantity, message: `Certo, ${quantity} pessoa${quantity === 1 ? "" : "s"}.`, clear: true }
      : { handled: true, valid: false, message: "Informe uma quantidade entre 1 e 20 pessoas." };
  }
  if (field === "date") {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input);
    if (!match) return { handled: true, valid: false, message: "Envie a data no formato DD/MM/AAAA." };
    const iso = `${match[3]}-${match[2]}-${match[1]}`;
    return Number.isNaN(new Date(`${iso}T12:00:00`).getTime())
      ? { handled: true, valid: false, message: "Essa data não é válida. Confira e envie novamente." }
      : { handled: true, valid: true, value: iso, message: "Data recebida.", clear: true };
  }
  const normalized = input.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "");
  if (/^(sim|confirmo|pode|ok)$/.test(normalized)) return { handled: true, valid: true, value: true, message: "Confirmação recebida.", clear: true };
  if (/^(nao|cancelar|cancela)$/.test(normalized)) return { handled: true, valid: true, value: false, message: "Tudo bem. A ação foi cancelada.", clear: true };
  return { handled: true, valid: false, message: "Responda *sim* para confirmar ou *não* para cancelar." };
}

