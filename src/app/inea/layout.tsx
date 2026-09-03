import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Termo INEA | Mais Trilha Menos Estresse",
  description: "Assinatura do Termo de Responsabilidade e Reconhecimento de Risco da Cachoeira do Saco Bravo.",
  robots: { index: false, follow: false },
};

export default function IneaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
