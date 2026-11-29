/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata("/contato", "Contato e reservas | Mais Trilha Menos Estresse", "Fale com a equipe do Mais Trilha Menos Estresse pelo WhatsApp e tire dúvidas sobre trilhas, viagens e reservas.");

export default function ContatoLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
