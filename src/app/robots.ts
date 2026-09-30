/* Mais Trilha Menos Estresse — Idealização e desenvolvimento principal: Wellington Ferreira de Oliveira. */

import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/', '/checkout', '/carrinho', '/album/dashboard', '/jogo2d'],
    },
    sitemap: 'https://www.maistrilhasmenosestresse.com/sitemap.xml',
  }
}
