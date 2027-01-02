import { roundOf } from './cup.ts';
import type { League, Match } from './types';

/** Das Spiel, das zeitlich am nächsten liegt, vorher oder nachher. */
export const nearest = (matches: Match[], now = Date.now()) =>
  matches.filter((m) => m.status !== 'postponed').reduce<Match | null>((a, b) => (a && Math.abs(Date.parse(a.utc) - now) <= Math.abs(Date.parse(b.utc) - now) ? a : b), null);

/**
 * Runden in der Reihenfolge, in der sie gespielt werden. Maßstab ist das mittlere Spiel,
 * damit eine vorgezogene Partie ihren Spieltag nicht nach vorn holt. Nummerierte stehen nach ihrer Nummer.
 */
export function roundsOf(matches: Match[], part: (m: Match) => string = roundOf): { name: string; matches: Match[]; mid: number }[] {
  const all = new Map<string, Match[]>();
  for (const m of matches) all.set(part(m), [...(all.get(part(m)) ?? []), m]);
  const rounds = [...all].map(([name, list]) => { const times = list.map((m) => Date.parse(m.utc)).sort((a, b) => a - b); return { name, matches: list, mid: times[times.length >> 1] }; }).sort((a, b) => a.mid - b.mid);
  const number = (name: string) => Number(/^(\d+)\. (Spieltag|Woche)/.exec(name)?.[1] ?? NaN);
  const numbered = rounds.filter((r) => number(r.name) >= 0).sort((a, b) => number(a.name) - number(b.name));
  return rounds.map((r) => (number(r.name) >= 0 ? numbered.shift()! : r));
}

/** Name der Runde, in der die Liga gerade steckt. Manche Ligen kennen keine. */
export const roundNow = (league: Pick<League, 'matches'>, now = Date.now()) => {
  const open = league.matches.filter((m) => m.status !== 'postponed');
  return roundsOf(open).reduce<{ name: string; mid: number } | null>((a, b) => (a && Math.abs(a.mid - now) <= Math.abs(b.mid - now) ? a : b), null)?.name ?? '';
};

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
