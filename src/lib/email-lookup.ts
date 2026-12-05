/* Mais Trilha Menos Estresse — busca segura de cadastros por e-mail. */

/**
 * Transforma um e-mail em padrão para `.ilike("email", ...)` sem curingas.
 *
 * No Postgres, `%` e `_` são curingas em LIKE/ILIKE e o PostgREST também trata
 * `*` como curinga. Sem escapar, um e-mail como `joao_silva@outlook.com`
 * casaria com `joao.silva@outlook.com` e poderia vincular o cadastro de outra
 * pessoa. Retorna `null` quando o valor não pode ser usado com segurança.
 */
export function emailLookupPattern(value: unknown): string | null {
  const email = String(value ?? "").trim().toLowerCase();
  if (!email || email.length > 254 || /[\s*]/.test(email) || !/^[^@]+@[^@]+\.[^@]+$/.test(email)) {
    return null;
  }
  return email.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/** Confere, depois da busca, que o e-mail encontrado é exatamente o mesmo. */
export function sameEmail(a: unknown, b: unknown) {
  const left = String(a ?? "").trim().toLowerCase();
  const right = String(b ?? "").trim().toLowerCase();
  return !!left && left === right;
}
