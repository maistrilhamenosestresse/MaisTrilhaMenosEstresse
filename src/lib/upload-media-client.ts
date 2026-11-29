/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

export async function uploadMediaToAws(file: File | Blob, originalName: string, onProgress?: (percent: number) => void) {
  onProgress?.(0);
  const contentType = file.type || inferContentType(originalName);
  if (contentType.startsWith('image/')) {
    const formData = new FormData();
    formData.append('folder', 'media-images');
    formData.append('file', file instanceof File ? file : new File([file], originalName, { type: contentType }));

    const result = await sendUpload('/api/upload/image', 'POST', formData, {}, onProgress);
    return result as { url: string; key: string; type: 'image'; size: number };
  }

  const response = await fetch('/api/admin/upload-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename: originalName, contentType, size: file.size }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Falha ao preparar upload para AWS');
  if (!result.signedUrl) throw new Error('URL de envio indisponível');
  await sendUpload(result.signedUrl, 'PUT', file, result.requiredHeaders || {'Content-Type':contentType}, onProgress);
  return result as { url: string; key: string; type: 'image' | 'video' | 'audio'; size: number };
}

function sendUpload(url:string, method:string, body:FormData|Blob, headers:Record<string,string>, onProgress?: (percent:number)=>void):Promise<any> {
 return new Promise((resolve,reject)=>{const xhr=new XMLHttpRequest();xhr.open(method,url);xhr.timeout=15*60*1000;Object.entries(headers).forEach(([k,v])=>xhr.setRequestHeader(k,v));xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress?.(Math.min(99,Math.round(e.loaded/e.total*100)));};xhr.onload=()=>{let data:any={};try{data=JSON.parse(xhr.responseText)}catch{}if(xhr.status>=200&&xhr.status<300){onProgress?.(100);resolve(data);}else{const code=xhr.responseText.match(/<Code>([^<]+)<\/Code>/)?.[1];reject(new Error(data.error||`Falha no upload (HTTP ${xhr.status}${code?' · '+code:''})`));}};xhr.onerror=()=>reject(new Error('Conexão interrompida. Confira a internet ou o CORS da AWS.'));xhr.ontimeout=()=>reject(new Error('Tempo de envio excedido. Tente novamente.'));xhr.onabort=()=>reject(new Error('Envio interrompido.'));xhr.send(body);});
}

function inferContentType(filename: string) {
  const extension = filename.split('.').pop()?.toLowerCase();
  return ({
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic',
    mp4: 'video/mp4', mov: 'video/quicktime', mp3: 'audio/mpeg', ogg: 'audio/ogg',
    wav: 'audio/wav', weba: 'audio/webm',
  } as Record<string, string>)[extension || ''] || 'application/octet-stream';
}
