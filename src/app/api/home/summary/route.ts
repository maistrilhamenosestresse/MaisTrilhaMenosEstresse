import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

type FeaturedAdventure = {
  id: string;
  title: string;
  date: string;
  description: string | null;
  meeting_point: string | null;
  images: string[] | null;
  flyer_url: string | null;
};

function normalizedDestination(title: string) {
  return title.trim().toLocaleLowerCase("pt-BR");
}

function summaryText(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > 150 ? `${text.slice(0, 147).trimEnd()}…` : text;
}

export async function GET() {
  const supabase = createSupabaseAdmin();
  const [clientsResult, agendasResult, reviewsResult] = await Promise.all([
    supabase.from("clients").select("id", { count: "exact", head: true }),
    supabase.from("agendas").select("id,title,date,description,meeting_point,images,flyer_url").order("date", { ascending: false }),
    supabase.from("avaliacoes").select("rating").eq("approved", true),
  ]);

  if (clientsResult.error || agendasResult.error || reviewsResult.error) {
    return NextResponse.json({ error: "Não foi possível carregar os dados reais da página inicial." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const agendas = (agendasResult.data || []) as FeaturedAdventure[];
  const uniqueDestinations = new Set(agendas.map((agenda) => normalizedDestination(agenda.title)).filter(Boolean));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const completed = agendas.filter((agenda) => agenda.date < today && (agenda.flyer_url || agenda.images?.[0]));
  const upcoming = agendas.filter((agenda) => agenda.date >= today && (agenda.flyer_url || agenda.images?.[0])).reverse();
  const featured: FeaturedAdventure[] = [];
  const featuredTitles = new Set<string>();
  for (const agenda of [...completed, ...upcoming]) {
    const key = normalizedDestination(agenda.title);
    if (!key || featuredTitles.has(key)) continue;
    featuredTitles.add(key);
    featured.push(agenda);
    if (featured.length === 3) break;
  }

  const ratings = (reviewsResult.data || []).map((review) => Number(review.rating)).filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
  const averageRating = ratings.length ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length : null;

  return NextResponse.json({
    stats: { adventurers: clientsResult.count || 0, destinations: uniqueDestinations.size, averageRating, reviewCount: ratings.length },
    featured: featured.map((agenda) => ({
      id: agenda.id,
      title: agenda.title,
      date: agenda.date,
      description: summaryText(agenda.description || agenda.meeting_point || "Uma experiência real do Mais Trilha."),
      image: agenda.flyer_url || agenda.images?.[0] || null,
    })),
  }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
