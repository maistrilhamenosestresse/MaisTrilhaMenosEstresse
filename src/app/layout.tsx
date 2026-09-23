/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import type { Metadata } from "next";
import "./globals.css";
import "./site.css";
import SiteFooter from "@/components/site/SiteFooter";
import VisualEditorBridge from "@/components/VisualEditorBridge";
import { Navigation } from "@/components/Navigation";
import { Toaster } from "sonner";
import LegacyPwaCleanup from "@/components/LegacyPwaCleanup";
import CookieConsentManager from "@/components/privacy/CookieConsentManager";

const logoUrl = process.env.NEXT_PUBLIC_LOGO_URL || 'https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/branding/logo.jpg?v=20260923-1836';
const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Mais Trilha Menos Estresse',
  alternateName: ['Mais Trilha', 'Mais Trilha, menos estresse', 'MaisTrilha'],
  url: 'https://www.maistrilhasmenosestresse.com',
  logo: logoUrl,
  sameAs: ['https://www.instagram.com/maistrilhamenosestresse'],
};
const websiteJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Mais Trilha Menos Estresse',
  url: 'https://www.maistrilhasmenosestresse.com',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://www.maistrilhasmenosestresse.com'),
  title: "Mais Trilha Menos Estresse » Ecoturismo, Trilhas e Bate-Volta",
  description: "Conheça um pouco da nossa história. Somos uma comunidade apaixonada pela natureza, aventura e bem-estar. Venha se desconectar do estresse e se reconectar com a vida através de trilhas incríveis!",
  keywords: ["Mais Trilha", "Mais Trilha, menos estresse", "Mais Trilha Menos Estresse", "Ecoturismo", "Trilhas", "Trekking", "Aventura", "Bate-Volta", "Viagens", "Natureza"],
  openGraph: {
    title: "Mais Trilha Menos Estresse",
    description: "Conheça um pouco da nossa história. Somos uma comunidade apaixonada pela natureza, aventura e bem-estar. Venha se desconectar do estresse e se reconectar com a vida através de trilhas incríveis!",
    images: [{
      url: logoUrl,
      width: 1200,
      height: 630,
      alt: 'Mais Trilha Menos Estresse Logo',
    }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: "Mais Trilha Menos Estresse",
    description: "Conheça um pouco da nossa história. Venha se desconectar do estresse e se reconectar com a vida através do ecoturismo!",
    images: [logoUrl],
  },
  icons: {
    icon: logoUrl,
    shortcut: logoUrl,
    apple: logoUrl,
  },
  applicationName: 'Mais Trilha Menos Estresse',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#071829',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body suppressHydrationWarning className="min-h-full flex flex-col max-w-full overflow-x-hidden">
        
        {/* Âncora de compatibilidade usada por módulos bancários instalados no navegador. */}
        <div id="_tela" style={{ display: 'none' }}></div>
        
        {/* JSON-LD Schema.org para o Google Search (Associação da Marca e Sitelinks) */}
        <script
          id="json-ld-organization"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <script
          id="json-ld-website"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteJsonLd).replace(/</g, '\\u003c'),
          }}
        />

        <Navigation />
        {children}
        <SiteFooter />
        <LegacyPwaCleanup />
        <CookieConsentManager gaId={process.env.NEXT_PUBLIC_GA_ID || ""} />
        <VisualEditorBridge />
        <Toaster theme="dark" position="bottom-right" />
      </body>
    </html>
  );
}
