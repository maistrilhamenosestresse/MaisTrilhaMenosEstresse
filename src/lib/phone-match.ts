/* Mais Trilha Menos Estresse — comparação de telefones para provar vínculo com um cadastro. */

/** Mesmo telefone brasileiro, ignorando máscara e o prefixo 55. */
export function samePhone(stored: unknown, submitted: unknown) {
  const a = normalize(stored);
  const b = normalize(submitted);
  return a.length >= 10 && a === b;
}

function normalize(value: unknown) {
  return String(value ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
}
