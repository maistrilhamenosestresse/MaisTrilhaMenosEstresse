/** Keep authentication material out of reports, action logs and conversation memory. */
export function redactIvaSecret(text: string) {
  if(/^\d{6}$|^\d{8}$/.test(text.trim()))return "[credencial omitida]";
  const normalized = text.trim().replace(/^\/?(?:nivi|iva|ia|assistente)\s*[,.:;-]?\s*/i, "");
  if (/^(?:senha(?:\s+admin)?|c[oó]digo(?:\s+admin)?|autorizar\s+admin)\s+\S+/i.test(normalized) || /^confirmar\s+\d{4,8}\b/i.test(normalized)) return "[credencial omitida]";
  return text
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[e-mail omitido]")
    .replace(/(?<!\d)(?:\+?55\s*)?(?:\(?\d{2}\)?[\s.-]*)?9?\d{4}[\s.-]*\d{4}(?!\d)/g, "[telefone omitido]");
}
