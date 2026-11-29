import "server-only";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export type InstagramPost = { id: string; caption?: string; media_type?: string; media_url?: string;
  timestamp?: string; like_count?: number; comments_count?: number };
function enabled(name: string) { if (process.env[name] !== "true") throw new Error("Integração desativada"); }
async function getJson(url: string, headers?: HeadersInit) {
  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Provedor HTTP ${response.status}`);
  return response.json() as Promise<Record<string, unknown>>;
}
export async function readInstagramProfile() {
  enabled("IVA_INSTAGRAM_READ_ENABLED");
  const id = process.env.INSTAGRAM_IG_USER_ID;
  const token = process.env.INSTAGRAM_GRAPH_ACCESS_TOKEN;
  const version = process.env.INSTAGRAM_GRAPH_VERSION;
  if (!id || !/^\d+$/.test(id) || !token || !version || !/^v\d+\.\d+$/.test(version)) throw new Error("Instagram não configurado");
  return getJson(`https://graph.facebook.com/${version}/${id}?fields=id,username,media_count,profile_picture_url`, { Authorization: `Bearer ${token}` });
}
export async function readInstagramMedia(limit = 12): Promise<InstagramPost[]> {
  enabled("IVA_INSTAGRAM_READ_ENABLED");
  const id = process.env.INSTAGRAM_IG_USER_ID;
  const token = process.env.INSTAGRAM_GRAPH_ACCESS_TOKEN;
  const version = process.env.INSTAGRAM_GRAPH_VERSION;
  if (!id || !/^\d+$/.test(id) || !token || !version || !/^v\d+\.\d+$/.test(version)) throw new Error("Instagram não configurado");
  const count = Math.max(1, Math.min(25, Math.floor(limit)));
  const data = await getJson(`https://graph.facebook.com/${version}/${id}/media?fields=id,caption,media_type,media_url,timestamp,like_count,comments_count&limit=${count}`, { Authorization: `Bearer ${token}` });
  return Array.isArray(data.data) ? data.data as InstagramPost[] : [];
}
export async function listPostizIntegrations() {
  enabled("IVA_POSTIZ_READ_ENABLED");
  const key = process.env.POSTIZ_API_KEY;
  if (!key) throw new Error("Postiz não configurado");
  return getJson("https://api.postiz.com/public/v1/integrations", { Authorization: key });
}
export function analyzeInstagramContent(posts: InstagramPost[]) {
  const valid = posts.filter((post) => post.id && typeof post.id === "string");
  const formats = valid.reduce<Record<string, number>>((counts, post) => {
    const kind = post.media_type || "UNKNOWN"; counts[kind] = (counts[kind] || 0) + 1; return counts;
  }, {});
  const measured = valid.filter((post) => Number.isFinite(post.like_count) && Number.isFinite(post.comments_count));
  const averageInteractions = measured.length
    ? measured.reduce((sum, post) => sum + Number(post.like_count) + Number(post.comments_count), 0) / measured.length : null;
  return { sampleSize: valid.length, formats, averageInteractions,
    visualIdentity: "não avaliada: requer imagens autorizadas e revisão humana", metricCaveat: "interações não equivalem a alcance ou conversões" };
}
export async function createEditorialDraft(input: { agendaId: string; title: string; caption: string; format: "feed" | "reel" | "story";
  provenance: "real_authorized" | "synthetic_labeled" | "none"; creatorId: string; mediaUrl?: string }) {
  enabled("IVA_EDITORIAL_DRAFTS_ENABLED");
  if (!/^[0-9a-f-]{36}$/i.test(input.agendaId) || !/^[0-9a-f-]{36}$/i.test(input.creatorId)) throw new Error("ID inválido");
  if (input.title.trim().length < 3 || input.caption.trim().length < 10) throw new Error("Rascunho incompleto");
  if (input.provenance === "synthetic_labeled" && !/ilustra[çc][ãa]o|conte[uú]do gerado/i.test(input.caption))
    throw new Error("Conteúdo sintético precisa ser identificado na legenda");
  const db = createSupabaseAdmin();
  const { data: agenda, error: agendaError } = await db.from("agendas").select("id,title,date,price")
    .eq("id", input.agendaId).maybeSingle();
  if (agendaError) throw agendaError;
  if (!agenda?.id) throw new Error("Trilha não encontrada");
  const { data, error } = await db.from("iva_editorial_drafts").insert({ source_agenda_id: agenda.id, title: input.title.trim(),
    caption: input.caption.trim(), format: input.format, media_provenance: input.provenance,
    media_url: input.mediaUrl || null, created_by: input.creatorId, status: "draft" }).select("id,status").single();
  if (error) throw error;
  return data as { id: string; status: "draft" };
}
