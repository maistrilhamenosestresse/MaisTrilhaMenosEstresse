import type { SyntheticProfile } from "./types";

const names = ["Ana", "Bia", "Caio", "Duda", "Eli", "Fê", "Gabi", "Hugo", "Iara", "João"];
const styles = ["direto", "curioso", "informal", "apressado", "detalhista"];

export function syntheticProfiles(count = 50): SyntheticProfile[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `synthetic-client-${String(index + 1).padStart(2, "0")}`,
    jid: `55990000${String(index + 1).padStart(4, "0")}@s.whatsapp.net`,
    firstName: `${names[index % names.length]} Teste ${index + 1}`,
    style: styles[index % styles.length],
    participants: (index % 6) + 1,
  }));
}
