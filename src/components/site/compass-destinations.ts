import type { GeoPoint } from '@/lib/compass-geo';
import { siteAssets } from './site-data';

export type CompassDestination = {
  id: string;
  name: string;
  description: string;
  image: string;
  href: string;
  fallbackBearing: number;
  coordinates?: GeoPoint;
};

/**
 * Direções exploratórias usadas enquanto os destinos editoriais não possuem
 * latitude/longitude confirmadas no banco. Ao cadastrar coordinates, a
 * experiência passa a usar bearing e distância reais após consentimento.
 */
export const compassDestinations: CompassDestination[] = [
  {
    id: 'acurui',
    name: 'Cachoeiras de Acuruí',
    description: 'Natureza, água cristalina e conexão real.',
    image: siteAssets.destinationWaterfall,
    href: '/agenda?destino=Cachoeiras%20de%20Acuru%C3%AD',
    fallbackBearing: 18,
  },
  {
    id: 'serra-do-cipo',
    name: 'Serra do Cipó',
    description: 'Caminhos de pedra, horizonte e liberdade.',
    image: siteAssets.destinationCipo,
    href: '/agenda?destino=Serra%20do%20Cip%C3%B3',
    fallbackBearing: 142,
  },
  {
    id: 'pico-do-itacolomi',
    name: 'Pico do Itacolomi',
    description: 'Altitude, história e uma vista inesquecível.',
    image: siteAssets.destinationItacolomi,
    href: '/agenda?destino=Pico%20do%20Itacolomi',
    fallbackBearing: 306,
  },
];

export const secretTrailBearing = 247;
