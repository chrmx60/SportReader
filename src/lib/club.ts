import logos from '../../config/logos.json';
import type { Team } from './types';

const MEDIA = 'https://r2.thesportsdb.com/images/media/';
const BASE = `${MEDIA}team/badge/`;
export const logoUrl = (slug: string, size: 'tiny' | 'small' = 'tiny', own?: string) => {
  const file = (logos as Record<string, string>)[slug];
  // Neue Vereine bringen ihr Logo aus dem Datenlauf mit.
  return file ? `${BASE}${file}/${size}` : own?.startsWith(MEDIA) ? `${own}/${size}` : own ?? null;
};

/** Weiße Logos, die nur auf dunklem Grund zu sehen sind */
export const WHITE_LOGOS = new Set(['thw-kiel', 'bfc-preussen', 'motogp', 'atp', 'dp-world-tour', 'eredivisie', 'ucl', 'uel', 'uecl', 'ehf-cl', 'regio-suedwest', 'bl1', 'bl2']);

/** Logo einer Sportart aus config/series.json */
export const seriesLogo = (path: string, size: 'tiny' | 'small') => `${MEDIA}${path}/${size}`;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (c: number[]) => {
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const onWhite = (c: number[]) => 1.05 / (luminance(c) + 0.05);

/**
 * Vereinsfarbe als Fläche mit lesbarer Schrift. Weiße Trikots nehmen die zweite Farbe.
 * Knapp zu helle Töne werden abgedunkelt, deutlich helle bekommen dunkle Schrift.
 */
export function clubStyle(team?: Pick<Team, 'colors'>): Record<string, string> {
  const [first, second] = team?.colors ?? ['#3A3A3C', '#FFFFFF'];
  let c = rgb(onWhite(rgb(first)) < 1.3 ? second : first);
  if (onWhite(c) < 3) return { '--club': `rgb(${c})`, '--on-club': '#0b0b0c' };
  while (onWhite(c) < 4.6) c = c.map((v) => Math.floor(v * 0.97));
  return { '--club': `rgb(${c})`, '--on-club': '#fff' };
}

export const NO_LEAGUE = 'Liga nicht in der App';
