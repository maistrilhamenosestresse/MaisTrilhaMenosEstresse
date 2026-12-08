import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { normalizeRecipient } from "./catalog";

// Respostas exigidas pelos modelos de marketing: "responda SAIR" e "responda QUERO ENTRAR".
const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();

export function niviKeyword(text: string): "opt_out" | "join_group" | null {
  const t = plain(text);
  if (/^(sair|parar|stop|cancelar ofertas|nao quero ofertas|nao quero mais receber)$/.test(t)) return "opt_out";
  if (/^quero entrar$/.test(t)) return "join_group";
  return null;
}

/** Variante sem/com o nono dígito, para casar telefones gravados de jeitos diferentes. */
export function samePhone(a: unknown, b: unknown) {
  const x = normalizeRecipient(a), y = normalizeRecipient(b);
  if (!x || !y) return false;
  const nine = (p: string) => (p.length === 12 ? p.slice(0, 4) + "9" + p.slice(4) : p);
  return nine(x) === nine(y);
}

async function clientsByPhone(from: string) {
  const digits = from.replace(/\D/g, "");
  if (digits.length < 10) return [];
  const { data, error } = await createSupabaseAdmin().from("clients").select("id,phone").ilike("phone", "%" + digits.slice(-8).slice(0, 4) + "%" + digits.slice(-4));
  if (error) throw error;
  return (data || []).filter(c => samePhone(c.phone, from));
}

export async function niviKeywordReply(from: string, text: string): Promise<{ text: string; restricted: true } | null> {
  const kind = niviKeyword(text);
  if (!kind) return null;
  if (kind === "opt_out") {
    const clients = await clientsByPhone(from);
    const now = new Date().toISOString();
    for (const c of clients) {
      const { error } = await createSupabaseAdmin().from("iva_commercial_consents").upsert(
        { client_id: c.id, whatsapp_marketing: false, source: "whatsapp_opt_out", revoked_at: now, updated_at: now }, { onConflict: "client_id" });
      if (error) throw error;
    }
    return { restricted: true, text: "Pronto! Você não vai mais receber novidades e ofertas da Nivi por aqui. 🧡\n\nAvisos sobre suas reservas, pagamentos e viagens continuam chegando normalmente. Se mudar de ideia, é só ajustar suas preferências no perfil do site." };
  }
  const url = process.env.NIVI_COMMUNITY_GROUP_URL?.trim();
  return { restricted: true, text: url && /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/.test(url)
    ? "Que bom ter você com a gente! 🧡 Este é o convite para o grupo da comunidade Mais Trilha Menos Estresse:\n\n" + url
    : "Que bom ter você com a gente! 🧡 Anotei seu interesse e a equipe vai te enviar o convite do grupo por aqui em breve." };
}
