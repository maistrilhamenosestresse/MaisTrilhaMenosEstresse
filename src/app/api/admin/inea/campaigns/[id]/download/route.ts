import { GetObjectCommand } from "@aws-sdk/client-s3";
import JSZip from "jszip";
import { NextResponse } from "next/server";
import { s3Client } from "@/lib/aws";
import { hasAdminSensitiveUnlock } from "@/lib/server/admin-sensitive-session";
import { requireAdminUser } from "@/lib/server/auth";
import { requireServerEnv } from "@/lib/server/env";
import { isUuid } from "@/lib/server/inea-signatures";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  if (!(await hasAdminSensitiveUnlock(auth.user.id))) {
    return NextResponse.json({ error: "Confirme a senha administrativa antes do download" }, { status: 423 });
  }
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Saída inválida" }, { status: 400 });

  const supabase = createSupabaseAdmin();
  const [{ data: campaign }, { data: signatures, error }] = await Promise.all([
    supabase.from("inea_signing_campaigns").select("id, title, visit_date, guide_name, guide_registration").eq("id", id).maybeSingle(),
    supabase.from("inea_visitor_signatures")
      .select("id, full_name, email, rg, cpf, phone, signed_at, signed_pdf_key, document_hash, signed_pdf_sha256")
      .eq("campaign_id", id).order("full_name"),
  ]);
  if (!campaign) return NextResponse.json({ error: "Saída não encontrada" }, { status: 404 });
  if (error || !signatures?.length) return NextResponse.json({ error: "Nenhum termo assinado nesta saída" }, { status: 404 });

  const bucket = requireServerEnv("AWS_BACKUP_BUCKET_NAME");
  const zip = new JSZip();
  const manifest = ["nome,email,rg,cpf,telefone,assinado_em,protocolo,hash_documento,hash_pdf"];
  await Promise.all(signatures.map(async (signature, index) => {
    const object = await s3Client.send(new GetObjectCommand({ Bucket: bucket, Key: signature.signed_pdf_key }));
    if (!object.Body) throw new Error(`PDF ausente: ${signature.id}`);
    const bytes = await object.Body.transformToByteArray();
    zip.file(`${String(index + 1).padStart(2, "0")}-${safeName(signature.full_name)}.pdf`, bytes);
    manifest.push([
      signature.full_name, signature.email, signature.rg, signature.cpf, signature.phone,
      signature.signed_at, signature.id, signature.document_hash, signature.signed_pdf_sha256,
    ].map(csvCell).join(","));
  }));
  zip.file("manifesto-de-assinaturas.csv", `\uFEFF${manifest.join("\n")}`);
  zip.file("LEIA-ME.txt", [
    "TERMOS INEA - CACHOEIRA DO SACO BRAVO",
    `Saída: ${campaign.title}`,
    `Data: ${campaign.visit_date}`,
    `Guia: ${campaign.guide_name}${campaign.guide_registration ? ` (${campaign.guide_registration})` : ""}`,
    `Participantes: ${signatures.length}`,
    "",
    "O manifesto CSV contém os hashes de integridade de cada documento.",
  ].join("\r\n"));
  const archive = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });

  await supabase.from("audit_logs").insert({
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "inea.campaign_documents_downloaded",
    resource_type: "inea_signing_campaign",
    resource_id: id,
    metadata: { signatures: signatures.length },
  });
  const archiveBody = archive.buffer.slice(
    archive.byteOffset,
    archive.byteOffset + archive.byteLength,
  ) as ArrayBuffer;
  return new Response(archiveBody, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="termos-inea-${safeName(campaign.title)}-${campaign.visit_date}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}

function safeName(value: string) {
  return String(value || "documento").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "documento";
}

function csvCell(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}
