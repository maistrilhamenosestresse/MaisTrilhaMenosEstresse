/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { NextResponse } from "next/server";
import { emailLookupPattern } from "@/lib/email-lookup";
import { requireAdminUser } from "@/lib/server/auth";
import { hasAdminSensitiveUnlock } from "@/lib/server/admin-sensitive-session";
import { createSupabaseAdmin } from "@/lib/server/supabase-admin";
import { assertSameOrigin, readJsonBody } from "@/lib/server/request";
import { isValidCpf, isValidPastDate } from "@/lib/registration-validation";

type ClientUpdateInput = {
  full_name?: unknown;
  email?: unknown;
  cpf?: unknown;
  rg?: unknown;
  birth_date?: unknown;
  phone?: unknown;
  emergency_contact_name?: unknown;
  emergency_contact_phone?: unknown;
  health_notes?: unknown;
  photo_url?: unknown;
  image_authorization?: unknown;
};

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const originError = assertSameOrigin(request);
  if (originError) return originError;

  const auth = await requireAdminUser();
  if (auth.response) return auth.response;
  if (!(await hasAdminSensitiveUnlock(auth.user.id))) {
    return NextResponse.json(
      { error: "Confirme novamente a senha administrativa." },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Cliente inválido." }, { status: 400 });
  }

  const parsed = await readJsonBody<ClientUpdateInput>(request, 50_000);
  if (parsed.response) return parsed.response;
  const normalized = normalizeClientUpdate(parsed.data);
  if ("error" in normalized) {
    return NextResponse.json({ error: normalized.error }, { status: 400 });
  }

  const supabase = createSupabaseAdmin();
  const { data: current, error: currentError } = await supabase
    .from("clients")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (currentError || !current) {
    return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404 });
  }

  const [{ data: cpfConflict }, { data: emailConflict }] = await Promise.all([
    supabase.from("clients").select("id").eq("cpf", normalized.cpf).neq("id", id).limit(1).maybeSingle(),
    supabase.from("clients").select("id").ilike("email", emailLookupPattern(normalized.email) || "!").neq("id", id).limit(1).maybeSingle(),
  ]);
  if (cpfConflict) {
    return NextResponse.json({ error: "Este CPF já pertence a outro cadastro." }, { status: 409 });
  }
  if (emailConflict) {
    return NextResponse.json({ error: "Este e-mail já pertence a outro cadastro." }, { status: 409 });
  }

  const emailChanged = String(current.email || "").toLowerCase() !== normalized.email;
  let authEmailUpdated = false;
  if (emailChanged && current.auth_user_id) {
    const { error: authError } = await supabase.auth.admin.updateUserById(
      String(current.auth_user_id),
      { email: normalized.email, email_confirm: true },
    );
    if (authError) {
      return NextResponse.json(
        { error: "Não foi possível atualizar o e-mail de acesso do cliente." },
        { status: 400 },
      );
    }
    authEmailUpdated = true;
  }

  const { data: client, error: updateError } = await supabase
    .from("clients")
    .update(normalized)
    .eq("id", id)
    .select("*")
    .single();

  if (updateError || !client) {
    if (authEmailUpdated && current.auth_user_id && current.email) {
      await supabase.auth.admin.updateUserById(String(current.auth_user_id), {
        email: String(current.email),
        email_confirm: true,
      }).catch(() => undefined);
    }
    return NextResponse.json({ error: "Não foi possível atualizar o cliente." }, { status: 400 });
  }

  const changedFields = Object.keys(normalized).filter(
    (field) => String(current[field] ?? "") !== String(client[field] ?? ""),
  );
  await supabase.from("audit_logs").insert({
    actor_id: auth.user.id,
    actor_email: auth.user.email,
    action: "admin.client_updated",
    resource_type: "client",
    resource_id: id,
    metadata: { changed_fields: changedFields, email_changed: emailChanged },
  });

  return NextResponse.json({ client, emailChanged });
}

function normalizeClientUpdate(input: ClientUpdateInput) {
  const fullName = String(input.full_name || "").trim();
  const email = String(input.email || "").trim().toLowerCase();
  const cpfDigits = digits(input.cpf);
  const rg = String(input.rg || "").trim();
  const birthDate = String(input.birth_date || "").trim();
  const phoneDigits = digits(input.phone);
  const emergencyName = String(input.emergency_contact_name || "").trim();
  const emergencyPhoneDigits = digits(input.emergency_contact_phone);
  const healthNotes = String(input.health_notes || "").trim();
  const photoUrl = String(input.photo_url || "").trim();

  if (fullName.length < 3 || fullName.length > 150) return { error: "Informe o nome completo." };
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return { error: "Informe um e-mail válido." };
  if (!isValidCpf(cpfDigits)) return { error: "Informe um CPF válido." };
  if (rg.length < 4 || rg.length > 30) return { error: "Informe um RG válido." };
  if (!isValidPastDate(birthDate)) return { error: "Informe uma data de nascimento válida." };
  if (phoneDigits.length < 10 || phoneDigits.length > 11) return { error: "Informe um telefone com DDD válido." };
  if (emergencyName.length < 3 || emergencyName.length > 150) return { error: "Informe o contato de emergência." };
  if (emergencyPhoneDigits.length < 10 || emergencyPhoneDigits.length > 11) return { error: "Informe um telefone de emergência válido." };
  if (healthNotes.length > 3_000) return { error: "As observações de saúde ultrapassam o limite permitido." };
  if (photoUrl.length > 1_000 || (photoUrl && !isAllowedMediaUrl(photoUrl))) return { error: "A foto precisa estar no armazenamento AWS autorizado." };
  if (typeof input.image_authorization !== "boolean") return { error: "Informe a autorização de uso de imagem." };

  return {
    full_name: fullName,
    email,
    cpf: formatCpf(cpfDigits),
    rg,
    birth_date: birthDate,
    phone: formatPhone(phoneDigits),
    emergency_contact_name: emergencyName,
    emergency_contact_phone: formatPhone(emergencyPhoneDigits),
    health_notes: healthNotes,
    photo_url: photoUrl || null,
    image_authorization: input.image_authorization,
  };
}

function isAllowedMediaUrl(value: string) {
  try {
    const url = new URL(value);
    const bucket = process.env.AWS_S3_BUCKET_NAME;
    const region = process.env.AWS_REGION || "us-east-1";
    return !!bucket && url.protocol === "https:" && url.hostname === `${bucket}.s3.${region}.amazonaws.com`;
  } catch {
    return false;
  }
}

function formatCpf(value: string) {
  return value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

function formatPhone(value: string) {
  return value.length === 11
    ? value.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3")
    : value.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
}

function digits(value: unknown) {
  return String(value || "").replace(/\D/g, "");
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
