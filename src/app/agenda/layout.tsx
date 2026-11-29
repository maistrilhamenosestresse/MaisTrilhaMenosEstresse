/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata("/agenda", "Agenda de trilhas, cachoeiras e viagens | Mais Trilha Menos Estresse", "Encontre próximas trilhas guiadas, trekking, cachoeiras e expedições. Confira datas, distância, nível e valores para reservar sua vaga.");

export default function AgendaLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
