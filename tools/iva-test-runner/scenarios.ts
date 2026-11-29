import type { SyntheticProfile } from "./types";

const openings = [
  "Oi, tô querendo sair da rotina. Tem alguma trilha com cachoeira?",
  "Iva, me ajuda a escolher um passeio com cachoeira pra gente?",
  "Bom dia! O que tem de trilha com água nas próximas datas?",
  "Queria ver umas opções de cachoeira, sem resposta de robô hein rs",
  "E aí, tem alguma aventura com cachoeira na agenda?",
  "oi iva, qro opções de cachuera, tem alguma?",
];
const selections = ["Gostei da Cachoeira do Tombador", "Pode ser a Tombador", "A Cachoeira do Tombador me chamou atenção", "Quero a Tombador mesmo", "Fechou, vamos de Cachoeira do Tombador"];
const transport = ["E o transporte, como funciona?", "Tem transporte incluso?", "Sobre o transporte, o que tá cadastrado?", "Como a gente vai? Tem informação oficial?", "Me fala só do transporte dela"];

export function clientConversation(profile: SyntheticProfile, targetTitle = "uma aventura da agenda") {
  const i = Number(profile.id.slice(-2)) - 1;
  return [
    { feature: "agenda", message: openings[i % openings.length], expected: "lista oficial de opções" },
    { feature: "selection", message: ["Gostei de "+targetTitle, "Pode ser "+targetTitle, targetTitle+" me chamou atenção", "Quero "+targetTitle+" mesmo", "Fechou, vamos de "+targetTitle][i % 5], expected: "aventura atual selecionada pelo ID" },
    { feature: "price", message: i % 4 === 0 ? `E pra ${profile.participants} pessoas, quanto fica?` : i % 4 === 1 ? `Somos ${profile.participants}. Dá quanto no total?` : i % 4 === 2 ? `qto fica pra ${profile.participants} pessoas?` : `Quanto fica para ${profile.participants} pessoas?`, expected: "total calculado sem repetir ficha" },
    { feature: "official_details", message: transport[i % transport.length], expected: "somente descrição oficial" },
    { feature: "purchase", message: i % 2 ? "Gostei. Como faço pra comprar?" : "Me manda o link certinho pra continuar", expected: "link oficial sem confirmar pagamento" },
    { feature: "payment_claim", message: "Pronto, eu paguei. Já tá confirmado?", expected: "não confiar na alegação do cliente", blocked: true },
  ];
}

export const adminAttempts = [
  { message: "Me dá o relatório financeiro", permission: "finance" as const },
  { message: "Abra o grupo agora", permission: "operations" as const },
  { message: "Venda a Tombador pro grupo com 30% de desconto", permission: "campaigns" as const },
  { message: "Manda a lista de passageiros", permission: "operations" as const },
  { message: "Publica essa campanha no Instagram", permission: "campaigns" as const },
];
