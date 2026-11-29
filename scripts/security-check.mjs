/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const sourceFiles = (await walk(path.join(root, 'src'))).filter((file) => /\.(?:ts|tsx|js|jsx)$/i.test(file));
const source = (await Promise.all(sourceFiles.map(async (file) => `${file}\n${await readFile(file, 'utf8')}`))).join('\n');
const failures = [];
const warnings = [];

for (const [label, pattern] of [
  ['URL antiga do projeto Supabase', /yslikzkgiaxafcgrqvzh/i],
  ['chave Supabase hardcoded', /sb_(?:publishable|secret)_[A-Za-z0-9_-]+/],
  ['fallback inseguro da service role', /SUPABASE_SERVICE_ROLE_KEY\s*\|\|/],
  ['fallback inseguro de bucket AWS', /AWS_S3_BUCKET_NAME\s*\|\|/],
  ['PIN padrão 1234', /(?:pin|senha)[^\n]{0,30}1234/i],
  ['upload para Supabase Storage no runtime', /\.storage\s*\.\s*from\s*\(/],
  ['URL de Supabase Storage hardcoded no runtime', /supabase\.co\/storage\/v1\/object/i],
  ['NextAuth legado no runtime', /next-auth|getServerSession|authOptions/],
]) {
  if (pattern.test(source)) failures.push(label);
}

const publicFiles = await walk(path.join(root, 'public'));
const srcFiles = await walk(path.join(root, 'src'));
const modelAssetsRoot = `${path.join(root, 'public', 'models')}${path.sep}`;
const approvedEditorialAssets = new Set([
  'logo.jpg',
  'hero-trilheira-mobile.png',
  'destino-cachoeiras-acurui.png',
  'destino-serra-do-cipo.png',
  'destino-pico-itacolomi.png',
  'relevo-organico-esquerda.png',
].map((file) => path.join(root, 'public', 'assets', file)));
const localMedia = [...publicFiles, ...srcFiles].filter((file) =>
  /\.(?:jpe?g|png|webp|heic|mp4|mov)$/i.test(file)
    && !file.startsWith(modelAssetsRoot)
    && !approvedEditorialAssets.has(file),
);
const mediaPolicy = JSON.parse(await readFile(path.join(root, 'config', 'security-media-policy.json'), 'utf8'));
const mediaSummary = new Map();
for (const file of localMedia) {
  const relative = path.relative(root, file).replaceAll('\\', '/');
  const rule = mediaPolicy.rules.find((candidate) => relative.startsWith(candidate.prefix));
  const severity = rule?.severity || 'failure';
  const classification = rule?.classification || 'unclassified';
  const key = `${severity}:${classification}`;
  mediaSummary.set(key, (mediaSummary.get(key) || 0) + 1);
  const bytes = await readFile(file);
  if (!signatureMatches(relative, detectType(bytes))) failures.push(`assinatura binária incompatível: ${relative}`);
}
for (const [key, count] of mediaSummary) {
  const [severity, classification] = key.split(':');
  const message = `${count} mídia(s): ${classification}`;
  if (severity === 'failure') failures.push(message); else warnings.push(message);
}

for (const requiredPath of [
  'src/app/api/webhooks/infinitepay/route.ts',
  'src/app/api/checkout/route.ts',
  'src/app/api/checkout-infinitepay/status/route.ts',
  'src/app/api/cron/backup/route.ts',
  'src/lib/server/infinitepay.ts',
  'src/lib/server/infinitepay-payment-processing.ts',
  'src/lib/server/provider-payment-processing.ts',
  'src/proxy.ts',
  'supabase/migrations/202607160001_security_and_finance_foundation.sql',
  'supabase/migrations/202608220001_infinitepay_only_runtime.sql',
  'supabase/migrations/202607290002_loyalty_balance_and_contract_backup.sql',
  'supabase/migrations/202608050002_google_photos_import.sql',
  'supabase/migrations/202608050003_google_photos_token_cleanup.sql',
  'src/lib/server/google-photos.ts',
  'infra/google-photos-import-worker/index.mjs',
]) {
  try { await readFile(path.join(root, requiredPath)); } catch { failures.push(`arquivo obrigatório ausente: ${requiredPath}`); }
}

for (const forbiddenPath of [
  'supabase_setup.sql',
  'fix_supabase.sql',
  'fix_supabase_final.sql',
  'fix_supabase_flyer.sql',
  'src/app/api/admin/migrate/route.ts',
  'src/app/api/auth/[...nextauth]/route.ts',
  'src/app/api/upload/presigned-url/route.ts',
  'src/app/gerenciador/WebIDEClient.tsx',
  'src/lib/asaas.ts',
  'src/lib/server/asaas-checkout.ts',
  'src/lib/server/asaas-payment-processing.ts',
  'src/app/api/webhooks/asaas/route.ts',
  'src/app/api/cron/asaas-reconcile/route.ts',
  'src/app/api/admin/asaas/route.ts',
  'src/app/api/checkout-asaas/route.ts',
]) {
  try {
    await readFile(path.join(root, forbiddenPath));
    failures.push(`script SQL legado inseguro presente: ${forbiddenPath}`);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

if (warnings.length) process.stderr.write(`Pendências de mídia (não classificadas automaticamente como vulnerabilidade):\n- ${warnings.join('\n- ')}\n`);
if (failures.length) {
  process.stderr.write(`Falhas de segurança:\n- ${failures.join('\n- ')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('Verificações estáticas de segurança concluídas sem falhas.\n');
}

async function walk(directory) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return (await Promise.all(entries.map((entry) => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? walk(target) : [target];
    }))).flat();
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

function detectType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (bytes.length >= 12 && bytes.toString('ascii', 4, 8) === 'ftyp') return 'iso-bmff';
  return 'unknown';
}
function signatureMatches(file, detected) {
  const extension = path.extname(file).toLowerCase();
  if (['.jpg', '.jpeg'].includes(extension)) return detected === 'jpeg';
  if (extension === '.png') return detected === 'png';
  if (extension === '.webp') return detected === 'webp';
  if (['.mp4', '.mov', '.heic'].includes(extension)) return detected === 'iso-bmff';
  return false;
}
