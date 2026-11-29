/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV === 'development';

/**
 * The Google Maps JavaScript runtime compiles small rendering helpers at run
 * time. Google documents `unsafe-eval` as a requirement for its allowlist CSP.
 * Keep that exception scoped to the public adventure routes that actually load
 * the 3D map instead of relaxing the policy across checkout and admin pages.
 */
function createContentSecurityPolicy(allowMapsRuntimeEval = false) {
  return [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  `script-src 'self' 'unsafe-inline'${isDevelopment || allowMapsRuntimeEval ? " 'unsafe-eval'" : ''} https://www.googletagmanager.com https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.ggpht.com https://*.googleusercontent.com blob:`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.amazonaws.com https://*.cartocdn.com https://*.tile.openstreetmap.org https://server.arcgisonline.com https://*.tile.opentopomap.org https://www.transparenttextures.com https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com",
  "media-src 'self' blob: https://*.amazonaws.com",
  "connect-src 'self' data: blob: https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://region1.google-analytics.com https://*.amazonaws.com https://*.googleapis.com https://*.gstatic.com https://*.google.com",
  "frame-src 'self' https://*.infinitepay.io https://*.infinitepay.com.br https://*.google.com",
  // Google Maps 3D can initialize rendering workers from its own trusted CDN.
  "worker-src 'self' blob: https://*.googleapis.com https://*.gstatic.com",
  "manifest-src 'self'",
  ].join("; ");
}

const contentSecurityPolicy = createContentSecurityPolicy();
const mapsContentSecurityPolicy = createContentSecurityPolicy(true);

const securityHeaders = [
  {
    key: 'X-DNS-Prefetch-Control',
    value: 'on'
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload'
  },
  {
    key: 'X-XSS-Protection',
    value: '1; mode=block'
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN'
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff'
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin'
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(), geolocation=(self), payment=(self), usb=(), serial=()'
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin-allow-popups'
  },
  {
    key: 'Content-Security-Policy',
    value: contentSecurityPolicy
  }
];

const mapsSecurityHeaders = securityHeaders.map((header) =>
  header.key === 'Content-Security-Policy'
    ? { ...header, value: mapsContentSecurityPolicy }
    : header,
);

const nextConfig: NextConfig = {
  // Mantém o observador do Turbopack dentro deste projeto no Windows. Sem esse
  // limite ele pode detectar a raiz F:\ como workspace e tentar ler pastas do
  // sistema, encerrando o `next dev` antes de abrir o localhost.
  turbopack: {
    root: process.cwd(),
  },
  allowedDevOrigins: ['127.0.0.1', 'localhost', '192.168.1.25'],
  outputFileTracingIncludes: {
    '/api/inea/saco-bravo/*': ['./src/assets/contracts/inea-saco-bravo-anexo-ii.pdf'],
  },
  images: {
    // No desenvolvimento, a mídia pública da AWS é entregue diretamente ao
    // navegador; em produção, o otimizador do Next continua ativo.
    unoptimized: isDevelopment,
    remotePatterns: [{
      protocol: 'https',
      hostname: `${process.env.AWS_S3_BUCKET_NAME || 'maistrilha-menosestresse'}.s3.${process.env.AWS_REGION || 'us-east-2'}.amazonaws.com`,
      pathname: '/**',
    }],
  },
  async headers() {
    return [
      {
        // Aplica os cabeçalhos corporativos de segurança em todas as rotas do site
        source: '/(.*)',
        headers: [...securityHeaders, ...((process.env.SEO_NOINDEX === 'true' || process.env.VERCEL_ENV === 'preview' || [process.env.VERCEL_URL,process.env.VERCEL_PROJECT_PRODUCTION_URL].some(v=>/teste-9313/.test(v||''))) ? [{key:'X-Robots-Tag',value:'noindex, follow'}] : [])],
      },
      {source: '/:path(login|cadastro|perfil|checkout|carrinho|pagamento|sucesso|contratos|inea|termo|cupom|jogo2d|bio|bolao|admin)/:rest*', headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      {source: '/corrida/:path*', headers:[{key:'X-Robots-Tag',value:'noindex, follow'}]},
      // These routes host the optional Google Maps 3D experience. This entry
      // comes after the global rule so its narrowly-scoped CSP takes priority.
      {
        source: '/agenda',
        headers: mapsSecurityHeaders,
      },
      {
        source: '/agenda/:path*',
        headers: mapsSecurityHeaders,
      },
    ];
  },
};

export default nextConfig;
