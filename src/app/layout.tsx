/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import type { Metadata } from "next";
import { BRAND, SITE, publicMetadata, jsonLd } from "@/lib/seo";
import "./globals.css";
import "./site.css";
import BrandOpening from "@/components/site/BrandOpening";
import SiteFooter from "@/components/site/SiteFooter";
import VisualEditorBridge from "@/components/VisualEditorBridge";
import { Navigation } from "@/components/Navigation";
import { Toaster } from "sonner";
import LegacyPwaCleanup from "@/components/LegacyPwaCleanup";
import CookieConsentManager from "@/components/privacy/CookieConsentManager";

const logoUrl = process.env.NEXT_PUBLIC_LOGO_URL || 'https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/branding/logo.jpg?v=20260923-1836';
const organizationJsonLd = {
  '@context': 'https://schema.org', '@type': 'Organization', '@id': SITE+'/#organization',
  name: BRAND, alternateName: ['Mais Trilha', 'MaisTrilha'], url: SITE, logo: logoUrl,
  description: 'Ecoturismo, trilhas guiadas, cachoeiras e expedições com saídas de Minas Gerais.',
  founder: {'@id': SITE+'/equipe/nivia-maria#person'}, sameAs: ['https://www.instagram.com/maistrilhamenosestresse/'],
};
const websiteJsonLd = {
  '@context': 'https://schema.org', '@type': 'WebSite', '@id': SITE+'/#website', name: BRAND,
  alternateName: 'Mais Trilha', url: SITE+'/', publisher: {'@id': SITE+'/#organization'}, inLanguage:'pt-BR',
};
const homeMetadata = publicMetadata("/", "Mais Trilha Menos Estresse | Trilhas e viagens de ecoturismo", "Trilhas guiadas, cachoeiras, trekking e viagens bate-volta com o Mais Trilha Menos Estresse. Confira a agenda, escolha sua aventura e reserve sua vaga.");
const {alternates: _canonical, openGraph: homeGraph, ...sharedMetadata} = homeMetadata;
const {url: _homeUrl, ...sharedGraph} = homeGraph || {};
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  ...sharedMetadata,
  openGraph: sharedGraph as Metadata["openGraph"],
  icons: { icon: { url: "/assets/favicon-maistrilha-v2.jpg", sizes: "240x240", type: "image/jpeg" }, shortcut: "/assets/favicon-maistrilha-v2.jpg", apple: "/assets/favicon-maistrilha-v2.jpg" },
  applicationName: BRAND,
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
      <head>
        {/* Cover the first paint on direct visits to the home page. */}
        <script dangerouslySetInnerHTML={{__html: `(function(){try{var d=document.documentElement;if(location.pathname==="/"&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){d.setAttribute("data-mt-opening","play");}}catch(e){}})();`}} />
        <style>{`html[data-mt-opening="play"] body:not(:has([data-mt-brand-opening]))::before{content:"";position:fixed;inset:0;z-index:2147482999;background:#0b1b21;pointer-events:none;animation:mt-opening-guard 3s step-end forwards}@keyframes mt-opening-guard{to{visibility:hidden}}@media(prefers-reduced-motion:reduce){html[data-mt-opening="play"] body::before{display:none!important}}`}</style>
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col max-w-full overflow-x-hidden">
        
        <BrandOpening />
        {/* Âncora de compatibilidade usada por módulos bancários instalados no navegador. */}
        <div id="_tela" style={{ display: 'none' }}></div>
        
        {/* JSON-LD Schema.org para o Google Search (Associação da Marca e Sitelinks) */}
        <script
          id="json-ld-organization"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLd(organizationJsonLd),
          }}
        />
        <script
          id="json-ld-website"
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLd(websiteJsonLd),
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
