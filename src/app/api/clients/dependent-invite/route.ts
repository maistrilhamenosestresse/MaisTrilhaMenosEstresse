/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { createHash } from 'node:crypto';
import { samePhone } from "@/lib/phone-match";
import { emailLookupPattern } from "@/lib/email-lookup";
import { NextResponse } from 'next/server';
import { createSupabaseAdmin } from '@/lib/server/supabase-admin';
import { assertSameOrigin, readJsonBody } from '@/lib/server/request';
import { signRegistrationNotification } from '@/lib/server/registration-notification';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { validateRegistrationInput } from '@/lib/registration-validation';
import { signClientContracts } from '@/lib/server/client-contracts';
import type { ContractType } from '@/lib/contracts';

type CompletionBody = {
  token?: string;
  full_name?: string; email?: string; cpf?: string; rg?: string; birth_date?: string;
  phone?: string; emergency_contact_name?: string; emergency_contact_phone?: string;
  health_notes?: string; photo_url?: string; image_authorization?: boolean; signature_url?: string;
  accepted_terms?: boolean;
  whatsapp_marketing_consent?: boolean; email_marketing_consent?: boolean; personalized_ads_consent?: boolean; marketing_version?: string;
};

export async function GET(request: Request) {
  const rateLimit = await enforceRateLimit(request, 'dependent-invite-read', 30, 3600);
  if (rateLimit) return rateLimit;
  const token = new URL(request.url).searchParams.get('token') || '';
  if (token.length < 32 || token.length > 100) return NextResponse.json({ error: 'Convite inválido' }, { status: 400 });
  const supabase = createSupabaseAdmin();
  const { data: invite } = await supabase.from('dependent_registration_invites')
    .select('client_id, expires_at, used_at, clients!dependent_registration_invites_client_id_fkey(full_name, cpf, phone)')
    .eq('token_hash', hashToken(token)).maybeSingle();
  if (!invite || invite.used_at || new Date(invite.expires_at) <= new Date()) {
    return NextResponse.json({ error: 'Convite inválido ou expirado' }, { status: 410 });
  }
  const client = invite.clients as any;
  return NextResponse.json({
    // Só o necessário para a pessoa reconhecer o convite; CPF e telefone ficam mascarados.
    invite: { full_name: client?.full_name || '', cpf: maskCpf(client?.cpf), phone: maskPhone(client?.phone) },
  });
}

export async function POST(request: Request) {
  const rateLimit = await enforceRateLimit(request, 'dependent-invite-complete', 10, 3600);
  if (rateLimit) return rateLimit;
  const originError = assertSameOrigin(request);
  if (originError) return originError;
  const parsed = await readJsonBody<CompletionBody>(request, 100_000);
  if (parsed.response) return parsed.response;
  const input = parsed.data;
  const token = String(input.token || '');
  const cpf = String(input.cpf || '').replace(/\D/g, '');
  const email = String(input.email || '').trim().toLowerCase();
  if (token.length < 32) {
    return NextResponse.json({ error: 'Convite inválido' }, { status: 400 });
  }
  const validationError = validateRegistrationInput(input);
  if (validationError) {
    return NextResponse.json({
      error: validationError.message,
      field: validationError.field,
      step: validationError.step,
    }, { status: 400 });
  }

  const supabase = createSupabaseAdmin();
  const { data: invite } = await supabase.from('dependent_registration_invites')
    .select('id, client_id, expires_at, used_at, clients!dependent_registration_invites_client_id_fkey(id, cpf, full_name, email, auth_user_id, birth_date, phone, accepted_terms_at, signature_url)')
    .eq('token_hash', hashToken(token)).maybeSingle();
  if (!invite || new Date(invite.expires_at) <= new Date()) {
    return NextResponse.json({ error: 'Convite inválido ou expirado' }, { status: 410 });
  }
  const invitedClient = invite.clients as any;
  if (String(invitedClient?.cpf || '').replace(/\D/g, '') !== cpf) {
    return NextResponse.json({ error: 'CPF não corresponde ao convite' }, { status: 403 });
  }
  if (invite.used_at) {
    const completed = invitedClient?.id
      && invitedClient?.full_name
      && invitedClient?.email
      && invitedClient?.birth_date
      && invitedClient?.phone
      && invitedClient?.accepted_terms_at
      && invitedClient?.signature_url;
    if (!completed) {
      return NextResponse.json({ error: 'Este convite já foi utilizado' }, { status: 410 });
    }
    return NextResponse.json({
      success: true,
      alreadyCompleted: true,
      client: { id: invitedClient.id },
    });
  }
  // O convite só completa um cadastro de acompanhante: exige o mesmo telefone
  // e nunca troca o e-mail/conta de quem já tem acesso próprio.
  if (!samePhone(invitedClient?.phone, input.phone)) {
    return NextResponse.json({ error: 'Use o mesmo WhatsApp informado na reserva.' }, { status: 403 });
  }
  if (invitedClient?.auth_user_id || (invitedClient?.email && String(invitedClient.email).trim().toLowerCase() !== email)) {
    return NextResponse.json({ error: 'Este cadastro já tem acesso próprio. Entre com o e-mail cadastrado para atualizar os dados.' }, { status: 409 });
  }
  const { data: emailOwner } = await supabase.from('clients').select('id').ilike('email', emailLookupPattern(email) || "!").neq('id', invite.client_id).limit(1).maybeSingle();
  if (emailOwner) return NextResponse.json({ error: 'E-mail já usado em outro cadastro' }, { status: 409 });
  if (!validAwsUrls([input.photo_url, input.signature_url])) {
    return NextResponse.json({ error: 'URL de documento inválida' }, { status: 400 });
  }

  const { data: client, error } = await supabase.from('clients').update({
    full_name: String(input.full_name).trim().slice(0, 150),
    email,
    rg: String(input.rg).trim().slice(0, 30),
    birth_date: input.birth_date,
    phone: input.phone,
    emergency_contact_name: String(input.emergency_contact_name).trim().slice(0, 150),
    emergency_contact_phone: String(input.emergency_contact_phone).trim().slice(0, 30),
    health_notes: String(input.health_notes || '').trim().slice(0, 3000),
    photo_url: input.photo_url || null,
    image_authorization: input.image_authorization === true,
    signature_url: input.signature_url || null,
    accepted_terms_at: new Date().toISOString(),
  }).eq('id', invite.client_id).select('*').single();
  if (error) return NextResponse.json({ error: 'Não foi possível concluir o cadastro' }, { status: 400 });

  try {
    await signClientContracts({
      client,
      signatureUrl: String(input.signature_url || ''),
      request,
      types: ['responsibility', 'insurance'] satisfies ContractType[],
      source: 'registration',
    });
  } catch (contractError: any) {
    return NextResponse.json({
      error: contractError.message || 'Não foi possível registrar os contratos assinados',
    }, { status: 400 });
  }

  if(input.marketing_version==="2026.12.03"){
    const {error:consentError}=await supabase.rpc("save_marketing_preferences",{p_client:client.id,p_whatsapp:input.whatsapp_marketing_consent===true,p_email:input.email_marketing_consent===true,p_ads:input.personalized_ads_consent===true,p_version:"2026.12.03",p_source:"dependent_invite"});
    if(consentError)console.error("Marketing preferences not recorded",consentError.code);
  }
  await supabase.from('dependent_registration_invites').update({ used_at: new Date().toISOString() }).eq('id', invite.id).is('used_at', null);
  return NextResponse.json({ success: true, client, notificationToken: signRegistrationNotification(client.id) });
}

function validAwsUrls(values: Array<string | undefined>) {
  const bucket = process.env.AWS_S3_BUCKET_NAME;
  const region = process.env.AWS_REGION || 'us-east-1';
  return values.filter(Boolean).every((value) => {
    try {
      const url = new URL(value!);
      return !!bucket && url.protocol === 'https:' && url.hostname === `${bucket}.s3.${region}.amazonaws.com`;
    } catch { return false; }
  });
}

function hashToken(value: string) {
  return createHash('sha256').update(value).digest('hex');
}


function maskCpf(value: unknown) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 11 ? `***.${digits.slice(3, 6)}.***-**` : '';
}

function maskPhone(value: unknown) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length >= 4 ? `(**) *****-${digits.slice(-4)}` : '';
}
