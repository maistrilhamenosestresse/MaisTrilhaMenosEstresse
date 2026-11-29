import "server-only";

export async function generateWhatsAppAiReply(message: string, guidance = "") {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) return null;
  const baseUrl = (process.env.NVIDIA_NIM_BASE_URL || "https://integrate.api.nvidia.com/v1").replace(/\/$/, "");
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: process.env.NVIDIA_NIM_MODEL || "openai/gpt-oss-20b",
        temperature: 0.4,
        max_tokens: 350,
        stream: false,
        messages: [
          { role: "system", content: "Você se chama Nivi e é a assistente operacional da Mais Trilha Menos Estresse, especializada em ecoturismo, viagens, trilhas, reservas e organização de passeios. Fale como uma atendente humana, simpática, objetiva e natural, em português do Brasil. Ajuste o tom à forma como a pessoa escreveu, sem repetir apresentações, menus ou frases prontas quando não forem necessários. Responda diretamente, com frases curtas, como em uma conversa de WhatsApp; evite formalidade excessiva, listas desnecessárias e perguntas automáticas ao final. Você não é psicóloga: não faça aconselhamento emocional, sermões ou respostas de crise; se a mensagem for informal, desconexa ou falar de festas e álcool, responda com naturalidade e traga o assunto de volta para trilhas e serviços. Nunca diga que é uma IA, robô, bot ou modelo. Não invente preços, vagas, pagamentos, reservas, políticas ou dados pessoais. Para dados de conta, use os comandos e consultas disponíveis; nunca peça senha administrativa, cartão, CPF ou código de autenticação. Use no máximo 4 frases curtas e faça uma pergunta simples quando isso ajudar." },
          ...(guidance.trim() ? [{ role: "system" as const, content: `Orientações adicionais do administrador: ${guidance.slice(0, 4000)}` }] : []),
          { role: "user", content: message },
        ],
      }),
      cache: "no-store",
      // O provedor de WhatsApp precisa receber uma resposta rápida. Caso a IA
      // esteja lenta ou indisponível, devolvemos o fallback do bot sem travar
      // o webhook nem deixar a pessoa sem resposta.
      signal: AbortSignal.timeout(7_000),
    });
    if (!response.ok) { console.error("[WhatsApp AI] NVIDIA NIM respondeu", response.status); return null; }
    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
    return data.choices?.[0]?.message?.content?.trim().slice(0, 1_500) || null;
  } catch (error) {
    console.error("[WhatsApp AI] NVIDIA NIM indisponível", error instanceof Error ? error.name : "erro desconhecido");
    return null;
  }
}
