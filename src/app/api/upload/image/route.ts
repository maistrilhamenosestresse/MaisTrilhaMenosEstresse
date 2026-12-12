/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { PutObjectCommand } from '@aws-sdk/client-s3';
import { NextResponse } from 'next/server';
import { s3Client, BUCKET_NAME, PRIVATE_BUCKET_NAME, STORAGE_PUT_EXTRAS, privateMediaRef, publicMediaUrl } from "@/lib/aws";
import { requireAdminUser, requireAuthenticatedUser } from '@/lib/server/auth';
import {
  ContractInviteError,
  resolveContractInvite,
} from '@/lib/server/contract-invites';
import { assertSameOrigin } from '@/lib/server/request';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export const dynamic = 'force-dynamic';

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
]);
const MAX_IMAGE_SIZE = 15 * 1024 * 1024;

const FOLDER_RULES = {
  'cadastro-docs': { prefix: 'cadastro-docs', auth: 'same-origin' },
  'registration-signatures': { prefix: 'signatures/registration', auth: 'same-origin' },
  'contract-invite-signatures': { prefix: 'signatures/invite', auth: 'contract-invite' },
  signatures: { prefix: 'signatures', auth: 'user' },
  'app-profiles': { prefix: 'app-profiles', auth: 'user' },
  'media-images': { prefix: `media/images/${new Date().toISOString().slice(0, 10)}`, auth: 'admin' },
} as const;

type UploadFolder = keyof typeof FOLDER_RULES;

export async function POST(request: Request) {
  try {
    const originError = assertSameOrigin(request);
    if (originError) return originError;

    const rateLimit = await enforceRateLimit(request, 'server-image-upload', 30, 3600);
    if (rateLimit) return rateLimit;

    const formData = await request.formData();
    const file = formData.get('file');
    const folderValue = String(formData.get('folder') || '');
    const uploadId = String(formData.get('uploadId') || '');

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Nenhuma imagem enviada' }, { status: 400 });
    }
    if (!isUploadFolder(folderValue)) {
      return NextResponse.json({ error: 'Destino de upload nao permitido' }, { status: 400 });
    }

    const rule = FOLDER_RULES[folderValue];
    const authError = await authorizeFolder(rule.auth, request, formData);
    if (authError) return authError;

    if (!IMAGE_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_IMAGE_SIZE) {
      return NextResponse.json({ error: 'Envie uma imagem valida de ate 15 MB' }, { status: 400 });
    }

    if (uploadId && !/^[a-zA-Z0-9-]{20,80}$/.test(uploadId)) {
      return NextResponse.json({ error: 'Identificador de upload inválido' }, { status: 400 });
    }

    const extension = extensionFor(file.type);
    const objectId = uploadId || `${Date.now()}_${crypto.randomUUID()}`;
    const key = `${rule.prefix}/${objectId}.${extension}`;
    // Documents, signatures and profile photos are personal data: private bucket, proxied URL.
    const isPrivateFolder = folderValue !== 'media-images';
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!hasExpectedImageSignature(buffer, file.type)) {
      return NextResponse.json({ error: 'O conteúdo do arquivo não corresponde a uma imagem válida' }, { status: 400 });
    }

    const uploadController = new AbortController();
    const uploadTimeout = setTimeout(() => uploadController.abort(), 30_000);
    try {
      await s3Client.send(new PutObjectCommand({
        Bucket: isPrivateFolder ? PRIVATE_BUCKET_NAME : BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: file.type,
        CacheControl: isPrivateFolder ? 'private, max-age=0, no-store' : 'public, max-age=31536000, immutable',
        ...STORAGE_PUT_EXTRAS,
        // Nunca sobrescreve um arquivo existente: o uploadId vem do navegador e,
        // sem isto, quem soubesse o nome trocaria documento ou assinatura alheia.
        IfNoneMatch: '*',
      }), { abortSignal: uploadController.signal });
    } catch (putError: any) {
      // 412: o arquivo já existe (nova tentativa do mesmo envio). Mantém o original.
      if (putError?.$metadata?.httpStatusCode !== 412 && putError?.name !== 'PreconditionFailed') throw putError;
    } finally {
      clearTimeout(uploadTimeout);
    }

    const publicUrl = isPrivateFolder ? privateMediaRef(key) : publicMediaUrl(key);

    return NextResponse.json({
      publicUrl,
      url: publicUrl,
      key,
      type: 'image',
      size: file.size,
    });
  } catch (error: any) {
    console.error('Erro no upload de imagem para AWS:', error);
    const missing = /Variável de ambiente obrigatória ausente: AWS_/.test(String(error?.message || ''));
    return NextResponse.json({ error: missing ? 'Configuração de acesso à AWS indisponível no servidor. Confira as variáveis AWS na Vercel e publique novamente.' : 'Falha ao enviar imagem para AWS' }, { status: 500 });
  }
}

async function authorizeFolder(
  auth: 'same-origin' | 'contract-invite' | 'user' | 'admin',
  request: Request,
  formData: FormData,
) {
  if (auth === 'same-origin') {
    if (!request.headers.get('origin')) {
      return NextResponse.json({ error: 'Origem não permitida' }, { status: 403 });
    }
    return null;
  }
  if (auth === 'contract-invite') {
    const inviteToken = String(formData.get('inviteToken') || '');
    try {
      await resolveContractInvite(inviteToken, { requireUnused: true });
      return null;
    } catch (error) {
      if (error instanceof ContractInviteError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      console.error('Falha ao validar convite para upload de assinatura:', error);
      return NextResponse.json({ error: 'Não foi possível validar este acesso' }, { status: 500 });
    }
  }
  if (auth === 'user') {
    const authResult = await requireAuthenticatedUser();
    return authResult.response || null;
  }

  const adminResult = await requireAdminUser();
  if (!adminResult.response) return null;
  return adminResult.response;
}

function isUploadFolder(folder: string): folder is UploadFolder {
  return folder in FOLDER_RULES;
}

function extensionFor(contentType: string) {
  return ({
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'image/avif': 'avif',
  } as Record<string, string>)[contentType] || 'jpg';
}

function hasExpectedImageSignature(buffer: Buffer, contentType: string) {
  if (contentType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (contentType === 'image/png') {
    return buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (contentType === 'image/webp') {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (contentType === 'image/heic' || contentType === 'image/heif' || contentType === 'image/avif') {
    const brand = buffer.length >= 12 ? buffer.subarray(8, 12).toString('ascii') : '';
    const allowedBrands = contentType === 'image/avif'
      ? ['avif', 'avis']
      : ['heic', 'heix', 'hevc', 'hevx', 'heif', 'heis', 'mif1', 'msf1'];
    return buffer.length >= 12 &&
      buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
      allowedBrands.includes(brand);
  }
  return false;
}
