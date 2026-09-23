/** Assets já públicos no site. Mockups são referências, não fotografias de destinos. */
const media = 'https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/legacy-media';
const heroLandscape = 'https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/media/migrated/images/7a3fbedd-5ea0-4504-8cc9-b496f3bae23c/b53274b7ab1c992ef47734805991ee3126b6bb6c2a47feac9470e62bd9ec4eae.jpg';
export const siteAssets = {
  logo: 'https://maistrilha-menosestresse.s3.us-east-2.amazonaws.com/branding/logo.jpg?v=20260923-1836',
  heroLandscape,
  // Composicao editorial mobile usada como referencia visual do mockup.
  heroMobileEditorial: '/assets/hero-trilheira-mobile.png',
  destinationWaterfall: '/assets/destino-cachoeiras-acurui.png',
  destinationCipo: '/assets/destino-serra-do-cipo.png',
  destinationItacolomi: '/assets/destino-pico-itacolomi.png',
  organicRelief: '/assets/relevo-organico-esquerda.png',
  landscape: `${media}/FotosEvideos/paisagem/IMG_0220.JPG`,
  founder: `${media}/FotosEvideos/equipe/Nivea.jpeg`,
  story: `${media}/FotosEvideos/Nivea/IMG_0521.JPG`,
  group: `${media}/FotosEvideos/Grupo/IMG_9320%20-%20Copia.JPG`,
  community: `${media}/FotosEvideos/Grupo/IMG_0997.JPG`,
};
export const siteLinks = [
  { href: '/', label: 'Início' }, { href: '/agenda', label: 'Aventuras' },
  { href: '/sobre', label: 'Sobre' }, { href: '/avaliacoes', label: 'Avaliações' },
  { href: '/contato', label: 'Contato' }, { href: '/album', label: 'Álbum' },
];
export const whatsappUrl = 'https://wa.me/5531998793939';
export const instagramUrl = 'https://www.instagram.com/maistrilhamenosestresse/';
export const currency = (value: number) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dateLabel = (value: string) => new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
