/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */
import "server-only";
import { customerOptions } from "./server/iva/customer-entry";
type WhatsAppMessage = { text: string } | { interactiveMenu: { body: string; footer?: string; buttonText: string; sections: Array<{ title: string; rows: Array<{ rowId: string; title: string; description?: string }> }> } } | { image: { url: string }; caption?: string } | { sticker: { url: string; pack?: string; author?: string } } | { document: { url: string }; caption?: string; fileName: string; mimetype: string } | { audio: { url: string }; mimetype: string; ptt?: boolean };
function cleanPhone(number: string) { const digits = number.replace(/[^0-9]/g, ""); return digits.startsWith("55") ? digits : `55${digits}`; }
async function sendWaAkg(target: string, message: WhatsAppMessage) {
  const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
  const apiKey = process.env.WA_AKG_API_KEY; const sessionId = process.env.WA_AKG_SESSION_ID;
  if (!baseUrl || !apiKey || !sessionId) return false;
  const jid = target.includes("@") ? target : `${cleanPhone(target)}@s.whatsapp.net`;
  const response = await fetch(`${baseUrl}/api/messages/${encodeURIComponent(sessionId)}/${encodeURIComponent(jid)}/send`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
    body: JSON.stringify({ message }), cache: "no-store", signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) console.error("[WA-AKG] Falha:", response.status, await response.text());
  return response.ok;
}
export async function sendWhatsAppPresence(number: string, presence: "composing" | "recording" | "paused") {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return true;
    const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
    const apiKey = process.env.WA_AKG_API_KEY; const sessionId = process.env.WA_AKG_SESSION_ID;
    if (!baseUrl || !apiKey || !sessionId) return false;
    const jid = number.includes("@") ? number : `${cleanPhone(number)}@s.whatsapp.net`;
    const response = await fetch(`${baseUrl}/api/chat/${encodeURIComponent(sessionId)}/${encodeURIComponent(jid)}/presence`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
      body: JSON.stringify({ presence }), cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch (error) { console.error("[WhatsApp] Erro de presença:", error); return false; }
}
async function sendEvolution(number: string, path: string, body: object) {
  const baseUrl = (process.env.EVOLUTION_API_URL || "http://localhost:8080").replace(/\/$/, "");
  const apiKey = process.env.EVOLUTION_API_KEY; const instance = process.env.EVOLUTION_INSTANCE_NAME || "maistrilhas";
  if (!apiKey) return false;
  const response = await fetch(`${baseUrl}/${path}/${instance}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: apiKey }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  if (!response.ok) console.error("[Evolution] Falha:", response.status, await response.text());
  return response.ok;
}
export async function sendWhatsAppText(number: string, text: string) {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") === "wa-akg") return await sendWaAkg(number, { text });
    return await sendEvolution(number, "message/sendText", { number: cleanPhone(number), options: { delay: 1200, presence: "composing" }, textMessage: { text } });
  } catch (error) { console.error("[WhatsApp] Erro:", error); return false; }
}

// Outbox-only receipt. A timeout is ambiguous, not proof that WA-AKG rejected the send.
export async function sendWhatsAppTextWithReceipt(number: string, text: string): Promise<
  { state: "accepted"; providerMessageId?: string } | { state: "rejected" | "uncertain"; reason: string }
> {
  const provider = process.env.WHATSAPP_PROVIDER || "evolution";
  const wa = provider === "wa-akg";
  const base = (wa ? process.env.WA_AKG_API_URL : process.env.EVOLUTION_API_URL || "http://localhost:8080")?.replace(/\/$/, "");
  const key = wa ? process.env.WA_AKG_API_KEY : process.env.EVOLUTION_API_KEY;
  const session = wa ? process.env.WA_AKG_SESSION_ID : process.env.EVOLUTION_INSTANCE_NAME || "maistrilhas";
  if (!base || !key || !session) return { state: "rejected", reason: "Provedor não configurado" };
  const jid = number.includes("@") ? number : `${cleanPhone(number)}@s.whatsapp.net`;
  const url = wa ? `${base}/api/messages/${encodeURIComponent(session)}/${encodeURIComponent(jid)}/send`
    : `${base}/message/sendText/${encodeURIComponent(session)}`;
  try {
    const response = await fetch(url, {
      method: "POST", headers: wa ? { "Content-Type": "application/json", "X-API-Key": key } : { "Content-Type": "application/json", apikey: key },
      body: JSON.stringify(wa ? { message: { text } } : { number: cleanPhone(number), options: { delay: 1200, presence: "composing" }, textMessage: { text } }),
      cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return { state: response.status >= 500 ? "uncertain" : "rejected", reason: `Provedor HTTP ${response.status}` };
    const body = await response.json().catch(() => null) as { status?: boolean; data?: { key?: { id?: string }; id?: string }; key?: { id?: string } } | null;
    if (wa && !body) return { state: "uncertain", reason: "Resposta do WA-AKG ilegível" };
    if (body?.status === false) return { state: "rejected", reason: "Provedor recusou a mensagem" };
    const id = body?.data?.key?.id || body?.data?.id || body?.key?.id;
    return { state: "accepted", ...(typeof id === "string" && id ? { providerMessageId: id } : {}) };
  } catch {
    return { state: "uncertain", reason: "Falha de rede ou timeout; aceitação desconhecida" };
  }
}

export async function setWhatsAppGroupAnnouncement(groupJid: string, announcement: boolean) {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return false;
    const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
    const apiKey = process.env.WA_AKG_API_KEY;
    const sessionId = process.env.WA_AKG_SESSION_ID;
    if (!baseUrl || !apiKey || !sessionId || !groupJid.endsWith("@g.us")) return false;
    const response = await fetch(`${baseUrl}/api/groups/${encodeURIComponent(sessionId)}/${encodeURIComponent(groupJid)}/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
      body: JSON.stringify({ setting: announcement ? "announcement" : "not_announcement" }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) console.error("[WA-AKG] Falha ao atualizar modo do grupo:", response.status, await response.text());
    return response.ok;
  } catch (error) {
    console.error("[WA-AKG] Erro ao atualizar modo do grupo:", error);
    return false;
  }
}

export async function getWhatsAppGroupInfo(groupJid: string) {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return null;
    const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
    const apiKey = process.env.WA_AKG_API_KEY;
    const sessionId = process.env.WA_AKG_SESSION_ID;
    if (!baseUrl || !apiKey || !sessionId || !groupJid.endsWith("@g.us")) return null;
    const response = await fetch(`${baseUrl}/api/groups/${encodeURIComponent(sessionId)}/${encodeURIComponent(groupJid)}`, {
      headers: { "X-API-Key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const data = await response.json() as { announce?: boolean; subject?: string; data?: { announce?: boolean; subject?: string } };
    const source = data.data || data;
    const repairText = (value: string) => /Ã|Â|�/.test(value) ? Buffer.from(value, "latin1").toString("utf8") : value;
    return { announce: typeof source.announce === "boolean" ? source.announce : null, subject: typeof source.subject === "string" ? repairText(source.subject) : null };
  } catch (error) {
    console.error("[WA-AKG] Erro ao consultar modo do grupo:", error);
    return null;
  }
}

export async function getWhatsAppGroupParticipants(groupJid: string) {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return [];
    const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
    const apiKey = process.env.WA_AKG_API_KEY; const sessionId = process.env.WA_AKG_SESSION_ID;
    if (!baseUrl || !apiKey || !sessionId || !groupJid.endsWith("@g.us")) return [];
    const response = await fetch(`${baseUrl}/api/groups/${encodeURIComponent(sessionId)}/${encodeURIComponent(groupJid)}`, { headers: { "X-API-Key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return [];
    const body = await response.json() as { participants?: unknown[]; data?: { participants?: unknown[] } };
    const rows = body.data?.participants || body.participants || [];
    return [...new Set(rows.map((row) => {
      if (typeof row === "string") return row;
      if (!row || typeof row !== "object") return "";
      const item = row as Record<string, unknown>;
      return String(item.id || item.jid || item.phoneJid || item.phoneNumber || "").replace(/:\d+(?=@)/, "");
    }).filter((jid) => /^\d{10,15}@(s\.whatsapp\.net|lid)$/.test(jid)))];
  } catch (error) { console.error("[WA-AKG] Erro ao consultar participantes do grupo:", error); return []; }
}

export async function getWhatsAppGroupAnnouncement(groupJid: string) {
  return (await getWhatsAppGroupInfo(groupJid))?.announce ?? null;
}

function normalizeGroupSearch(value: string) {
  return value.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()
    .split(" ").filter(Boolean).map((token) => token.length > 4 && token.endsWith("s") ? token.slice(0, -1) : token).join(" ");
}

export async function listWhatsAppGroups() {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return [];
    const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
    const apiKey = process.env.WA_AKG_API_KEY;
    const sessionId = process.env.WA_AKG_SESSION_ID;
    if (!baseUrl || !apiKey || !sessionId) return [];
    const response = await fetch(`${baseUrl}/api/groups/${encodeURIComponent(sessionId)}`, {
      headers: { "X-API-Key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const body = await response.json() as { data?: Array<{ jid?: string; subject?: string; participants?: unknown[] }> };
    const groups = (body.data || [])
      .filter((group) => typeof group.jid === "string" && group.jid.endsWith("@g.us") && typeof group.subject === "string")
      .map((group) => ({
        jid: group.jid as string,
        name: group.subject as string,
        participantCount: Array.isArray(group.participants) ? group.participants.length : null,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, "pt-BR"));
    return await Promise.all(groups.map(async (group) => group.participantCount !== null
      ? group
      : { ...group, participantCount: (await getWhatsAppGroupParticipants(group.jid)).length }));
  } catch (error) {
    console.error("[WA-AKG] Erro ao listar grupos:", error);
    return [];
  }
}

export async function findWhatsAppGroupsByName(name: string) {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return [];
    const baseUrl = process.env.WA_AKG_API_URL?.replace(/\/$/, "");
    const apiKey = process.env.WA_AKG_API_KEY;
    const sessionId = process.env.WA_AKG_SESSION_ID;
    if (!baseUrl || !apiKey || !sessionId) return [];
    const response = await fetch(`${baseUrl}/api/groups/${encodeURIComponent(sessionId)}`, {
      headers: { "X-API-Key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const body = await response.json() as { data?: Array<{ jid?: string; subject?: string }> };
    const wanted = normalizeGroupSearch(name);
    if (!wanted) return [];
    const wantedTokens = wanted.split(" ");
    return (body.data || []).map((group) => ({ jid: group.jid || "", subject: group.subject || "" }))
      .filter((group) => group.jid.endsWith("@g.us") && group.subject)
      .map((group) => {
        const normalized = normalizeGroupSearch(group.subject);
        const tokenMatches = wantedTokens.filter((token) => normalized.includes(token)).length;
        const score = normalized === wanted ? 100 : normalized.includes(wanted) || wanted.includes(normalized) ? 80 : tokenMatches;
        return { ...group, score };
      })
      .filter((group) => group.score > 0)
      .sort((left, right) => right.score - left.score)
      .filter((group, index, groups) => index === 0 || group.score === groups[0].score)
      .slice(0, 5);
  } catch (error) {
    console.error("[WA-AKG] Erro ao localizar grupo:", error);
    return [];
  }
}
export type IvaNativeButton = {type:"quick_reply";displayText:string;id:string}|{type:"cta_url";displayText:string;url:string};
export async function sendWhatsAppCustomerQuickReplies(number:string,text:string,options?:{title?:string;image?:string;buttons:IvaNativeButton[]}){
  if ((process.env.WHATSAPP_PROVIDER||"evolution")!=="wa-akg") return false;
  const base=process.env.WA_AKG_API_URL?.replace(/\/$/,""),key=process.env.WA_AKG_API_KEY,session=process.env.WA_AKG_SESSION_ID;
  if(!base||!key||!session)return false;
  const jid=number.includes("@")?number:`${cleanPhone(number)}@s.whatsapp.net`;
  if(!/^\d{10,15}@s\.whatsapp\.net$/.test(jid))return false;
  try{
    const response=await fetch(`${base}/api/messages/${encodeURIComponent(session)}/${encodeURIComponent(jid)}/interactive`,{
      method:"POST",headers:{"Content-Type":"application/json","X-API-Key":key},cache:"no-store",signal:AbortSignal.timeout(15000),
      body:JSON.stringify({title:options?.title||"🌿 Mais Trilha Menos Estresse",body:text,footer:"Nivi • Atendimento",...(options?.image?{header:{image:{url:options.image}}}:{}),buttons:options?.buttons||customerOptions.slice(0,3).map(o=>({type:"quick_reply",displayText:o.title,id:o.id}))})
    });
    const result=await response.json().catch(()=>null);
    if(!response.ok||result?.status!==true){console.error("[Nivi] Quick Reply não aceito",response.status);return false;}
    return true;
  }catch(error){console.error("[Nivi] Falha de envio Quick Reply",error instanceof Error?error.name:"unknown");return false;}
}
export async function sendWhatsAppMenu(number: string, text: string, customer = false) {
  if(customer){
    // Same native endpoint and payload as the WA-AKG Interactive Tester.
    const sent=await sendWhatsAppCustomerQuickReplies(number,text);
    if(sent)return true;
    return sendWhatsAppText(number,text.replace("Escolha um botão abaixo ou escreva do seu jeito.","Escreva o que deseja.")+"\n\n"+customerOptions.map((o,i)=>`${i+1}. ${o.title}`).join("\n"));
  }
  const menu: WhatsAppMessage = { interactiveMenu: {
    body: text,
    footer: "Mais Trilha Menos Estresse",
    buttonText: "Ver opções",
    sections: [
      { title: "Minha conta", rows: [
        { rowId: "perfil", title: "Meu perfil", description: "XP, nível e dados da conta" },
        { rowId: "saldo", title: "Meu saldo", description: "Pontos, cashback e XP" },
        { rowId: "ranking", title: "Meu ranking", description: "Veja sua posição na comunidade" },
        { rowId: "link", title: "Meu link de indicação", description: "Convide amigos e acompanhe benefícios" },
      ] },
      { title: "Experiências", rows: [
        { rowId: "minhas trilhas", title: "Minhas trilhas", description: "Consulte suas reservas" },
        { rowId: "comprar", title: "Encontrar uma trilha", description: "Conheça as próximas experiências" },
        { rowId: "ativar", title: "Vincular meu acesso", description: "Conecte este WhatsApp ao seu cadastro" },
      ] },
    ],
  } };
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") === "wa-akg") {
      const sent = await sendWaAkg(number, menu);
      // Alguns clientes/sessões Web não aceitam Native Flow. Nessa situação,
      // preserve a conversa enviando imediatamente um menu textual utilizável.
      if (sent && (customer || process.env.WA_AKG_MENU_TEXT_FALLBACK === "false")) return true;
      return await sendWaAkg(number, { text: customer ? text : `${text}\n\nSe o botão não aparecer, escreva o nome da opção, como *meu perfil* ou *minhas trilhas*.` });
    }
    return await sendWhatsAppText(number, customer ? text : `${text}\n\nDigite: perfil, saldo, ranking, link, minhas trilhas, comprar ou ativar.`);
  } catch (error) { console.error("[WhatsApp] Erro de menu:", error); return false; }
}
export async function sendWhatsAppImage(number: string, imageUrl: string, caption = "") {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") === "wa-akg") return await sendWaAkg(number, { image: { url: imageUrl }, caption });
    return await sendEvolution(number, "message/sendMedia", { number: cleanPhone(number), options: { delay: 1500, presence: "composing" }, mediaMessage: { mediatype: "image", caption, media: imageUrl } });
  } catch (error) { console.error("[WhatsApp] Erro de imagem:", error); return false; }
}
export async function sendWhatsAppSticker(number: string, filePath: string) {
  try {
    if ((process.env.WHATSAPP_PROVIDER || "evolution") !== "wa-akg") return false;
    const baseUrl = (process.env.WHATSAPP_STICKER_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://127.0.0.1:3100").replace(/\/$/, "");
    const normalizedPath = filePath.startsWith("/") ? filePath : `/assets/Figurinhas-Ia/${filePath}`;
    if (!normalizedPath.startsWith("/assets/Figurinhas-Ia/") || normalizedPath.includes("..")) return false;
    const encodedPath = normalizedPath.split("/").map((part) => encodeURIComponent(part)).join("/");
    return await sendWaAkg(number, { sticker: {
      url: `${baseUrl}${encodedPath}`,
      pack: "Mais Trilha Menos Estresse",
      author: "Nivi",
    } });
  } catch (error) { console.error("[WhatsApp] Erro de figurinha:", error); return false; }
}
export async function sendWhatsAppPdf(number: string, bytes: Uint8Array, fileName: string, caption = "") {
  try {
    const base64 = Buffer.from(bytes).toString("base64");
    if ((process.env.WHATSAPP_PROVIDER || "evolution") === "wa-akg") return await sendWaAkg(number, { document: { url: `data:application/pdf;base64,${base64}` }, caption, fileName, mimetype: "application/pdf" });
    return await sendEvolution(number, "message/sendMedia", { number: cleanPhone(number), options: { delay: 1500 }, mediaMessage: { mediatype: "document", fileName, caption, media: base64 } });
  } catch (error) { console.error("[WhatsApp] Erro de PDF:", error); return false; }
}
export async function sendWhatsAppAudio(number: string, bytes: Uint8Array, mimetype = "audio/ogg; codecs=opus") {
  try {
    const base64 = Buffer.from(bytes).toString("base64");
    if ((process.env.WHATSAPP_PROVIDER || "evolution") === "wa-akg") {
      const dataMime = mimetype.replace(/;\s+/g, ";");
      return await sendWaAkg(number, { audio: { url: `data:${dataMime};base64,${base64}` }, mimetype, ptt: true });
    }
    return await sendEvolution(number, "message/sendWhatsAppAudio", { number: cleanPhone(number), options: { delay: 1200, presence: "recording" }, audioMessage: { audio: base64, encoding: true } });
  } catch (error) { console.error("[WhatsApp] Erro de áudio:", error); return false; }
}
