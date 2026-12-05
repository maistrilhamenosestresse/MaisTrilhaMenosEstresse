import { createHash, createHmac, randomUUID } from "node:crypto";
import { emailLookupPattern } from "@/lib/email-lookup";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { s3Client } from "@/lib/aws";
import { isValidCpf } from "@/lib/registration-validation";
import { requireServerEnv } from "@/lib/server/env";
import { generateIneaSignedPdf, sourceIneaDocumentHash } from "@/lib/server/inea-pdf";
import {
  cleanIneaText,
  createIneaReceiptToken,
  formatCpf,
  formatPhone,
  hashIneaCampaignToken,
  INEA_DOCUMENT_VERSION,
} from "@/lib/server/inea-signatures";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

type SignatureInput = {
  fullName?: unknown;
  email?: unknown;
  rg?: unknown;
  cpf?: unknown;
  phone?: unknown;
  signatureDataUrl?: unknown;
  acceptedRisks?: unknown;
  acceptedRules?: unknown;
  confirmedTruth?: unknown;
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const campaign = await findCampaign(token);
  if (!campaign) {
    return NextResponse.json({ error: "Convite não encontrado" }, { status: 404 });
  }

  const supabase = createSupabaseAdmin();
  const { count } = await supabase
    .from("inea_visitor_signatures")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaign.id);

  return NextResponse.json({
    campaign: {
      title: campaign.title,
      guideName: campaign.guide_name,
      guideRegistration: campaign.guide_registration,
      visitDate: campaign.visit_date,
      maxSignatures: campaign.max_signatures,
      signedCount: count || 0,
      active: campaign.active && new Date(campaign.expires_at) > new Date(),
      expiresAt: campaign.expires_at,
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;

  const rateLimit = await enforceRateLimit(request, "inea-signature", 8, 60 * 60);
  if (rateLimit) return rateLimit;

  const parsed = await readJsonBody<SignatureInput>(request, 3_000_000);
  if (parsed.response) return parsed.response;
  const validation = validateSignatureInput(parsed.data);
  if ("error" in validation) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { token } = await context.params;
  const tokenHash = hashIneaCampaignToken(token);
  const campaign = await findCampaign(token);
  if (!campaign) {
    return NextResponse.json({ error: "Convite não encontrado" }, { status: 404 });
  }
  if (!campaign.active || new Date(campaign.expires_at) <= new Date()) {
    return NextResponse.json({ error: "Este convite está encerrado" }, { status: 410 });
  }

  const supabase = createSupabaseAdmin();
  const signatureId = randomUUID();
  const signedAt = new Date().toISOString();
  const sourceHash = await sourceIneaDocumentHash();
  const signatureHash = createHash("sha256").update(validation.signaturePng).digest("hex");
  const documentHash = createHash("sha256").update(JSON.stringify({
    version: INEA_DOCUMENT_VERSION,
    sourceHash,
    campaignId: campaign.id,
    title: campaign.title,
    guideName: campaign.guide_name,
    guideRegistration: campaign.guide_registration || null,
    visitDate: campaign.visit_date,
    participant: {
      fullName: validation.fullName,
      email: validation.email,
      rg: validation.rg,
      cpf: validation.cpf,
      phone: validation.phone,
    },
    signatureHash,
    signedAt,
  })).digest("hex");

  const pdf = await generateIneaSignedPdf({
    signatureId,
    fullName: validation.fullName,
    rg: validation.rg,
    cpf: validation.cpf,
    phone: validation.phone,
    guideName: campaign.guide_name,
    guideRegistration: campaign.guide_registration,
    visitDate: campaign.visit_date,
    signedAt,
    documentHash,
    signaturePng: validation.signaturePng,
  });
  const signedPdfSha256 = createHash("sha256").update(pdf).digest("hex");
  const privateBucket = requireServerEnv("AWS_BACKUP_BUCKET_NAME");
  const objectPrefix = `legal/inea/${campaign.id}/${signatureId}`;
  const signatureKey = `${objectPrefix}/assinatura.png`;
  const signedPdfKey = `${objectPrefix}/termo-inea-assinado.pdf`;

  try {
    await Promise.all([
      s3Client.send(new PutObjectCommand({
        Bucket: privateBucket,
        Key: signatureKey,
        Body: validation.signaturePng,
        ContentType: "image/png",
        CacheControl: "private, no-store",
        ServerSideEncryption: "AES256",
        Metadata: { signatureId, documentHash },
      })),
      s3Client.send(new PutObjectCommand({
        Bucket: privateBucket,
        Key: signedPdfKey,
        Body: pdf,
        ContentType: "application/pdf",
        ContentDisposition: `attachment; filename="termo-inea-${signatureId}.pdf"`,
        CacheControl: "private, no-store",
        ServerSideEncryption: "AES256",
        Metadata: { signatureId, documentHash, signedPdfSha256 },
      })),
    ]);

    const clientId = await resolveClientId(validation.cpf, validation.email);
    const ipHash = createHmac("sha256", requireServerEnv("RATE_LIMIT_SECRET"))
      .update(request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown")
      .digest("hex");
    const { error } = await supabase.rpc("register_inea_visitor_signature", {
      p_id: signatureId,
      p_campaign_id: campaign.id,
      p_campaign_token_hash: tokenHash,
      p_client_id: clientId,
      p_full_name: validation.fullName,
      p_email: validation.email,
      p_rg: validation.rg,
      p_cpf: validation.cpf,
      p_cpf_digits: validation.cpfDigits,
      p_phone: validation.phone,
      p_signature_key: signatureKey,
      p_signed_pdf_key: signedPdfKey,
      p_document_version: INEA_DOCUMENT_VERSION,
      p_document_hash: documentHash,
      p_source_document_hash: sourceHash,
      p_signed_pdf_sha256: signedPdfSha256,
      p_signed_at: signedAt,
      p_ip_hash: ipHash,
      p_user_agent: request.headers.get("user-agent") || "",
    });
    if (error) throw error;

    await supabase.from("audit_logs").insert({
      action: "inea.term_signed",
      resource_type: "inea_visitor_signature",
      resource_id: signatureId,
      metadata: {
        campaign_id: campaign.id,
        client_id: clientId,
        document_version: INEA_DOCUMENT_VERSION,
        document_hash: documentHash,
        signed_pdf_sha256: signedPdfSha256,
      },
    });

    const receiptToken = createIneaReceiptToken(signatureId, signedPdfSha256);
    return NextResponse.json({
      success: true,
      protocol: signatureId,
      downloadUrl: `/api/inea/signatures/${signatureId}/pdf?receipt=${encodeURIComponent(receiptToken)}`,
    }, { status: 201 });
  } catch (error) {
    await Promise.allSettled([
      s3Client.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: signatureKey })),
      s3Client.send(new DeleteObjectCommand({ Bucket: privateBucket, Key: signedPdfKey })),
    ]);
    const rawMessage = error && typeof error === "object" && "message" in error
      ? String(error.message)
      : "";
    const allowedMessages = [
      "Este participante já assinou o termo desta saída",
      "O limite de assinaturas desta saída foi atingido",
      "Este convite do INEA está encerrado",
      "Convite do INEA inválido",
    ];
    const message = allowedMessages.find((item) => rawMessage.includes(item))
      || "Não foi possível registrar a assinatura. Tente novamente.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

async function findCampaign(token: string) {
  if (!token || token.length < 30 || token.length > 100) return null;
  const { data, error } = await createSupabaseAdmin()
    .from("inea_signing_campaigns")
    .select("id, title, guide_name, guide_registration, visit_date, max_signatures, active, expires_at")
    .eq("token_hash", hashIneaCampaignToken(token))
    .maybeSingle();
  if (error) {
    console.error("Falha ao consultar campanha do INEA:", error.message);
    return null;
  }
  return data;
}

async function resolveClientId(cpf: string, email: string) {
  const supabase = createSupabaseAdmin();
  const byCpf = await supabase.from("clients").select("id").eq("cpf", cpf).limit(1).maybeSingle();
  if (byCpf.data?.id) return byCpf.data.id;
  const byEmail = await supabase.from("clients").select("id").ilike("email", emailLookupPattern(email) || "!").limit(1).maybeSingle();
  return byEmail.data?.id || null;
}

function validateSignatureInput(input: SignatureInput) {
  const fullName = cleanIneaText(input.fullName, 150);
  const email = cleanIneaText(input.email, 254).toLowerCase();
  const rg = cleanIneaText(input.rg, 40);
  const cpfDigits = cleanIneaText(input.cpf, 20).replace(/\D/g, "");
  const phoneDigits = cleanIneaText(input.phone, 30).replace(/\D/g, "");
  const signatureDataUrl = String(input.signatureDataUrl || "");
  if (fullName.split(" ").filter(Boolean).length < 2) return { error: "Informe seu nome completo" };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Informe um e-mail válido" };
  if (rg.length < 4) return { error: "Informe seu RG" };
  if (!isValidCpf(cpfDigits)) return { error: "Informe um CPF válido" };
  if (phoneDigits.length < 10 || phoneDigits.length > 11) return { error: "Informe um telefone com DDD" };
  if (input.acceptedRisks !== true || input.acceptedRules !== true || input.confirmedTruth !== true) {
    return { error: "Leia e confirme todos os itens obrigatórios" };
  }
  const match = signatureDataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return { error: "Faça sua assinatura no campo indicado" };
  const signaturePng = Buffer.from(match[1], "base64");
  if (signaturePng.length < 100 || signaturePng.length > 1_500_000 || signaturePng.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    return { error: "Assinatura inválida" };
  }
  return {
    fullName,
    email,
    rg,
    cpfDigits,
    cpf: formatCpf(cpfDigits),
    phone: formatPhone(phoneDigits),
    signaturePng,
  };
}
