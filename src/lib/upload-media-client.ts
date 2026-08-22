/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

export async function uploadMediaToAws(file: File | Blob, originalName: string) {
  const contentType = file.type || inferContentType(originalName);
  if (contentType.startsWith('image/')) {
    const formData = new FormData();
    formData.append('folder', 'media-images');
    formData.append('file', file instanceof File ? file : new File([file], originalName, { type: contentType }));

    const response = await fetch('/api/upload/image', {
      method: 'POST',
      body: formData,
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Falha ao enviar imagem para AWS');
    return result as { url: string; key: string; type: 'image'; size: number };
  }

  const response = await fetch('/api/admin/upload-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: originalName, contentType, size: file.size }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha ao preparar upload para AWS');
  let upload: Response;
  try {
    upload = await fetch(result.signedUrl, {
      method: 'PUT',
      headers: result.requiredHeaders || { 'Content-Type': contentType },
      body: file,
    });
  } catch {
    throw new Error(
      'A AWS bloqueou a conexão do navegador. Verifique o CORS do bucket e tente novamente.',
    );
  }
  if (!upload.ok) {
    const errorBody = await upload.text().catch(() => '');
    const awsCode = errorBody.match(/<Code>([^<]+)<\/Code>/)?.[1];
    const detail = awsCode ? ` (${awsCode})` : ` (HTTP ${upload.status})`;
    throw new Error(`Falha ao enviar mídia para AWS${detail}`);
  }
  return result as { url: string; key: string; type: 'image' | 'video'; size: number };
}

function inferContentType(filename: string) {
  const extension = filename.split('.').pop()?.toLowerCase();
  return ({
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
    mp4: 'video/mp4', mov: 'video/quicktime',
  } as Record<string, string>)[extension || ''] || 'application/octet-stream';
}
