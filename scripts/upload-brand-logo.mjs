import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const root = process.cwd();
await loadEnv(path.join(root, '.env.local'));

const source = path.join(root, 'public', 'assets', 'logo.jpg');
const key = 'branding/logo.jpg';
const bucket = required('AWS_S3_BUCKET_NAME');
const region = process.env.AWS_REGION || 'us-east-1';
const info = await stat(source);
const s3 = new S3Client({
  region,
  credentials: {
    accessKeyId: required('AWS_ACCESS_KEY_ID'),
    secretAccessKey: required('AWS_SECRET_ACCESS_KEY'),
  },
});

await s3.send(new PutObjectCommand({
  Bucket: bucket,
  Key: key,
  Body: createReadStream(source),
  ContentLength: info.size,
  ContentType: 'image/jpeg',
  CacheControl: 'public, max-age=300, must-revalidate',
  ServerSideEncryption: 'AES256',
  Metadata: { source: 'public/assets/logo.jpg' },
}));

const uploaded = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
if (uploaded.ContentLength !== info.size) {
  throw new Error(`Tamanho inesperado no S3: ${uploaded.ContentLength ?? 0} bytes`);
}

const url = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
process.stdout.write(`${url}\n${uploaded.ContentLength} bytes\n`);

async function loadEnv(file) {
  const content = await readFile(file, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match || process.env[match[1]]) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    process.env[match[1]] = value;
  }
}

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Variável obrigatória ausente: ${name}`);
  return value;
}
