export type IvaMenuAction = "activate" | "profile" | "balance" | "ranking" | "referral" | "reservations" | "find_trail";

export type IvaActiveMenu = {
  id: "main" | "profile";
  expiresAt: string;
  options: Array<{ number: number; action: IvaMenuAction; label: string }>;
};

const TTL_MS = 5 * 60_000;

const mainOptions: IvaActiveMenu["options"] = [
  { number: 1, action: "activate", label: "Vincular meu acesso" },
  { number: 2, action: "profile", label: "Meu perfil" },
  { number: 3, action: "balance", label: "Meu saldo" },
  { number: 4, action: "ranking", label: "Meu ranking" },
  { number: 5, action: "referral", label: "Meu link de indicação" },
  { number: 6, action: "reservations", label: "Minhas trilhas e reservas" },
  { number: 7, action: "find_trail", label: "Encontrar uma trilha" },
];

const profileOptions: IvaActiveMenu["options"] = [
  { number: 1, action: "profile", label: "Ver perfil, XP e nível" },
  { number: 2, action: "balance", label: "Ver saldo e pontos" },
  { number: 3, action: "reservations", label: "Ver trilhas e reservas" },
  { number: 4, action: "ranking", label: "Ver ranking" },
  { number: 5, action: "referral", label: "Ver link de indicação" },
];

export function createIvaMenu(id: IvaActiveMenu["id"], now = Date.now()): IvaActiveMenu {
  return { id, expiresAt: new Date(now + TTL_MS).toISOString(), options: id === "profile" ? profileOptions : mainOptions };
}

export function renderIvaMenu(menu: IvaActiveMenu) {
  const title = menu.id === "profile" ? "Opções reais da sua conta" : "Como posso ajudar?";
  return `*${title}*\n\n${menu.options.map((option) => `${option.number}. ${option.label}`).join("\n")}\n\nResponda com o número enquanto este menu estiver aberto.`;
}

export function resolveIvaMenuChoice(value: string, raw: unknown, now = Date.now()): { action?: IvaMenuAction; error?: "missing" | "expired" | "invalid" } {
  // Menus possuem opções curtas. Telefones, datas e outros números longos
  // pertencem ao formulário/conversa ativa e nunca devem virar escolha de menu.
  if (!/^\d{1,2}$/.test(value.trim())) return {};
  if (!raw || typeof raw !== "object") return { error: "missing" };
  const menu = raw as Partial<IvaActiveMenu>;
  if (!menu.expiresAt || !Array.isArray(menu.options)) return { error: "missing" };
  if (new Date(menu.expiresAt).getTime() <= now) return { error: "expired" };
  const selected = menu.options.find((option) => option.number === Number(value));
  return selected ? { action: selected.action } : { error: "invalid" };
}

export function commandForMenuAction(action: IvaMenuAction) {
  return ({ activate: "ativar", profile: "perfil", balance: "saldo", ranking: "ranking", referral: "link", reservations: "minhas trilhas", find_trail: "comprar" } as const)[action];
}
