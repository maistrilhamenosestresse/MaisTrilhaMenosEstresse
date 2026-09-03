import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { s3Client } from "@/lib/aws";
import { hasAdminSensitiveUnlock } from "@/lib/server/admin-sensitive-session";
import { requireAdminUser } from "@/lib/server/auth";
import { requireServerEnv } from "@/lib/server/env";
import { isUuid, verifyIneaReceiptToken } from "@/lib/server/inea-signatures";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) return NextResponse.json({ error: "Documento inválido" }, { status: 400 });

  const receipt = new URL(request.url).searchParams.get("receipt") || "";
  let adminAuthorized = false;
  if (!receipt) {
    const auth = await requireAdminUser();
    if (auth.response) return auth.response;
    if (!(await hasAdminSensitiveUnlock(auth.user.id))) {
      return NextResponse.json({ error: "Confirme a senha administrativa antes do download" }, { status: 423 });
    }
    adminAuthorized = true;
  }

  const supabase = createSupabaseAdmin();
  const { data: signature } = await supabase
    .from("inea_visitor_signatures")
    .select("id, full_name, signed_pdf_key, signed_pdf_sha256")
    .eq("id", id)
    .maybeSingle();
  if (!signature) {
    return NextResponse.json(
      { error: receipt ? "Comprovante inválido" : "Documento não encontrado" },
      { status: receipt ? 401 : 404 },
    );
  }

  if (!adminAuthorized && !verifyIneaReceiptToken(id, signature.signed_pdf_sha256, receipt)) {
    return NextResponse.json({ error: "Comprovante inválido" }, { status: 401 });
  }

  const object = await s3Client.send(new GetObjectCommand({
    Bucket: requireServerEnv("AWS_BACKUP_BUCKET_NAME"),
    Key: signature.signed_pdf_key,
  }));
  if (!object.Body) return NextResponse.json({ error: "Arquivo indisponível" }, { status: 404 });
  const bytes = await object.Body.transformToByteArray();
  const safeName = String(signature.full_name || "participante")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  return new Response(body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="termo-inea-${safeName || id}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
