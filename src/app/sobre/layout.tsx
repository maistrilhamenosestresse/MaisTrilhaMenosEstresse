/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata("/sobre", "Nossa história | Mais Trilha Menos Estresse", "Conheça a origem do Mais Trilha Menos Estresse, a história da Nívea Maria e das mulheres que iniciaram nossa comunidade de ecoturismo.");

export default function SobreLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
