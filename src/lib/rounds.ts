import { roundOf } from './cup.ts';
import type { League, Match } from './types';

/** Das Spiel, das zeitlich am nächsten liegt, vorher oder nachher. */
export const nearest = (matches: Match[], now = Date.now()) =>
  matches.filter((m) => m.status !== 'postponed').reduce<Match | null>((a, b) => (a && Math.abs(Date.parse(a.utc) - now) <= Math.abs(Date.parse(b.utc) - now) ? a : b), null);

/** Name der Runde, in der die Liga gerade steckt. Manche Ligen kennen keine. */
export const roundNow = (league: Pick<League, 'matches'>, now = Date.now()) => { const m = nearest(league.matches, now); return m ? roundOf(m) : ''; };

/** Was eine Liga auf einen Blick zeigt: laufende, nächste und letzte Spiele. Bei gleicher Zeit stehen Spiele der Favoriten vorn. */
export function glance(matches: Match[], favorites: string[], size = 4) {
  const own = (m: Match) => Number(favorites.includes(m.home) || favorites.includes(m.away));
  const early = (a: Match, b: Match) => a.utc.localeCompare(b.utc) || own(b) - own(a);
  return {
    live: matches.filter((m) => m.status === 'live').sort((a, b) => own(b) - own(a) || early(a, b)),
    next: matches.filter((m) => m.status === 'scheduled').sort(early).slice(0, size),
    last: matches.filter((m) => m.status === 'final').sort((a, b) => b.utc.localeCompare(a.utc) || own(b) - own(a)).slice(0, size),
  };
}
