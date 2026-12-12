import { NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PRIVATE_BUCKET_NAME, R2_ENABLED, parseMediaRef, privateMediaRef, s3Client } from "@/lib/aws";
import { isAdminUser, requireAuthenticatedRequest, resolveAuthenticatedClient } from "@/lib/server/auth";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";

export const dynamic = "force-dynamic";

const notFound = () => NextResponse.json({ error: "Arquivo não encontrado" }, { status: 404, headers: { "Cache-Control": "private, no-store" } });

/**
 * Personal files (signatures, registration photos, documents) live in a private
 * bucket. Only an administrator, or the client the file belongs to, gets a
 * short-lived link to it. Anyone else sees "not found", never whether it exists.
 */
export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  if (!R2_ENABLED) return notFound();
  const { key: parts } = await params;
  const ref = privateMediaRef((parts || []).map((part) => decodeURIComponent(part)).join("/"));
  const parsed = parseMediaRef(ref);
  if (!parsed?.private) return notFound();

  const auth = await requireAuthenticatedRequest(request);
  if (auth.response) return auth.response;

  let allowed = await isAdminUser(auth.user);
  if (!allowed) {
    const client = await resolveAuthenticatedClient(auth.user);
    if (client?.id) {
      allowed = client.photo_url === ref || client.signature_url === ref;
      if (!allowed) {
        const { count } = await createSupabaseAdmin()
          .from("client_contracts")
          .select("id", { count: "exact", head: true })
          .eq("client_id", client.id)
          .eq("signature_url", ref);
        allowed = Boolean(count);
      }
    }
  }
  if (!allowed) return notFound();

  const url = await getSignedUrl(
    s3Client,
    new GetObjectCommand({ Bucket: PRIVATE_BUCKET_NAME, Key: parsed.key, ResponseCacheControl: "private, no-store" }),
    { expiresIn: 120 },
  );
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
