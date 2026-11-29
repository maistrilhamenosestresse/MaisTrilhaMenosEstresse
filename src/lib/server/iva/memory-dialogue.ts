import "server-only";
import { deleteAllIvaMemories, deleteIvaMemory, listIvaMemories, putIvaMemory, setMemoryConsent } from "./memory";

function normalized(text: string) { return text.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, ""); }
export type ConversationMemoryFallback = { text: string; context: Record<string, unknown> };

/** Compatibility path for installations where the opt-in memory migration has
 * not been authorized yet. It persists only declared preferences inside the
 * already existing, identity-scoped WhatsApp conversation context. */
export function handleConversationMemoryFallback(text: string, current: Record<string, unknown>): ConversationMemoryFallback | null {
  const input = normalized(text).replace(/^(nivi|iva|assistente)[,.:;\s]+/, "").trim();
  const stored = current.ivaDeclaredPreferences && typeof current.ivaDeclaredPreferences === "object"
    ? { ...(current.ivaDeclaredPreferences as Record<string, string>) } : {};
  if (/\b(?:ativar|autorizar) (?:a |minha )?memoria\b/.test(input)) {
    const preference = input.match(/minha preferencia (?:e|eh) (?:por )?(.{2,160})/)?.[1]?.replace(/[.!?]+$/, "").trim();
    if (preference) stored.estilo = preference;
    return {
      text: preference
        ? `Guardei temporariamente nesta conversa esta preferência: *${preference}*. Você pode consultar, corrigir ou apagar quando quiser. A memória permanente ainda depende da configuração do banco.`
        : "Ativei a memória temporária desta conversa. Diga explicitamente o que deseja que eu guarde. A memória permanente ainda depende da configuração do banco.",
      context: { ...current, ivaMemoryConsent: true, ivaDeclaredPreferences: stored, memoryStorage: "conversation_context" },
    };
  }
  if (/\b(?:apagar|apague|excluir|exclua|remover|remova) (?:todas )?(?:as )?minhas (?:memorias|informacoes|preferencias)\b/.test(input)) {
    return { text: "Apaguei as preferências guardadas nesta conversa e desativei a memória.", context: { ...current, ivaMemoryConsent: false, ivaDeclaredPreferences: {}, memoryStorage: "conversation_context" } };
  }
  if (/\b(minhas preferencias|o que voce lembra (?:de mim|sobre mim)|qual tipo de trilha eu prefiro|voce lembra do que conversamos|mostre tudo o que voce lembra sobre mim)\b/.test(input)) {
    const entries = Object.entries(stored);
    return { text: entries.length ? `Estas são as preferências temporárias desta conversa que você autorizou:\n${entries.map(([key, value]) => `• ${key}: ${value}`).join("\n")}\n\nPara excluir, diga *Nivi, apague todas as minhas memórias*. A memória permanente ainda depende da configuração do banco.` : "Você ainda não tem preferências autorizadas guardadas nesta conversa.", context: current };
  }
  const preference = input.match(/^(?:minha preferencia (?:e|eh) (?:por )?|eu prefiro )(.{2,160})$/)?.[1]?.replace(/[.!?]+$/, "").trim();
  if (preference) {
    if (current.ivaMemoryConsent !== true) return { text: "Antes de guardar isso, diga *Nivi, quero ativar minha memória*.", context: current };
    stored.estilo = preference;
    return { text: `Entendi. Atualizei sua preferência para *${preference}*.`, context: { ...current, ivaDeclaredPreferences: stored, memoryStorage: "conversation_context" } };
  }
  return null;
}
export async function handleIvaMemoryDialogue(jid: string, text: string): Promise<string | null> {
  const input = normalized(text).replace(/^(nivi|iva|assistente)[,.:;\s]+/, "").trim();
  try {
    if (/\b(?:ativar|autorizar) (?:a |minha )?memoria\b/.test(input)) {
      await setMemoryConsent(jid, "preference", true);
      const statedPreference = input.match(/minha preferencia (?:e|eh) (?:por )?(.{2,160})/);
      if (statedPreference) {
        await putIvaMemory(jid, "preference", "estilo", statedPreference[1].replace(/[.!?]+$/, "").trim());
        return `Pronto, sua memória foi ativada e guardei esta preferência: *${statedPreference[1].replace(/[.!?]+$/, "").trim()}*. Você pode consultar, corrigir ou apagar isso quando quiser.`;
      }
      return "Pronto, sua memória foi ativada. Posso guardar preferências que você me disser explicitamente. Para apagar tudo depois, escreva *apagar minhas memórias*.";
    }
    if (/^(desativar|revogar) (minha )?memoria$/.test(input)) {
      await setMemoryConsent(jid, "preference", false);
      return "Desativei a memória de preferências e apaguei os dados dessa categoria.";
    }
    if (/\b(?:apagar|apague|excluir|exclua|remover|remova) (?:todas )?(?:as )?minhas (?:memorias|informacoes|preferencias)\b/.test(input)) {
      await deleteAllIvaMemories(jid);
      return "Apaguei as memórias e consentimentos ligados ao seu cadastro.";
    }
    if (/\b(minhas preferencias|o que voce lembra (?:de mim|sobre mim)|listar minhas memorias|qual tipo de trilha eu prefiro|voce lembra do que conversamos|mostre tudo o que voce lembra sobre mim)\b/.test(input)) {
      const items = await listIvaMemories(jid, "preference");
      return items.length ? `Estas são as preferências que você autorizou:\n${items.map((item) => `• ${item.key}: ${item.value}`).join("\n")}\n\nPara excluir tudo, diga *Nivi, apague todas as minhas memórias*.` : "Você ainda não me informou preferências para guardar. Se quiser ativar, diga *Nivi, quero ativar minha memória*.";
    }
    const forget = input.match(/^(?:esquecer|apagar) (?:minha preferencia )?([a-z0-9_.-]{1,80})$/);
    if (forget) {
      const item = (await listIvaMemories(jid, "preference")).find((entry) => entry.key === forget[1]);
      if (!item) return "Não encontrei essa preferência na sua memória.";
      await deleteIvaMemory(jid, item.id);
      return `Esqueci a preferência *${forget[1]}*.`;
    }
    const remember = input.match(/^lembrar (?:que )?(?:minha preferencia )?([a-z0-9_.-]{1,80})\s*:\s*(.{1,200})$/);
    if (remember) {
      await putIvaMemory(jid, "preference", remember[1], remember[2]);
      return `Anotei sua preferência *${remember[1]}*. Você pode consultá-la ou apagá-la quando quiser.`;
    }
    const naturalPreference = input.match(/^(?:minha preferencia (?:e|eh) (?:por )?|eu prefiro )(.{2,160})$/);
    if (naturalPreference) {
      const value = naturalPreference[1].replace(/[.!?]+$/, "").trim();
      await putIvaMemory(jid, "preference", "estilo", value);
      return `Entendi. Guardei que você prefere *${value}*. Você pode corrigir ou apagar essa informação quando quiser.`;
    }
    return null;
  } catch (error) {
    if (error instanceof Error && /Consentimento/.test(error.message)) return "Antes de guardar algo, escreva *autorizar memória*. Só guardo preferências que você pedir explicitamente.";
    if (error instanceof Error && /não verificada/.test(error.message)) return "Para proteger seus dados, vincule e confirme seu WhatsApp ao cadastro antes de usar a memória.";
    throw error;
  }
}
