import { SERIES, type SeriesInfo } from './series';
import { SPORT_NAMES } from './sports';
import type { Index } from './types';

/* Alles, was es in der App gibt, nach Sportart. */

/** Ligen ohne Spielplan in der App, zum Nachschlagen. Nummern aus Wikidata. Nur für Sportarten, die es hier schon gibt. */
const MORE: Record<string, [string, string][]> = {
  Fußball: [['Q202699', 'Super League Schweiz'], ['Q43310', 'Deutsche Nationalmannschaft']],
  Eishockey: [['Q315442', 'Oberliga'], ['Q301660', 'ICE Hockey League'], ['Q688866', 'National League'], ['Q392130', 'Svenska Hockeyligan'], ['Q456107', 'Liiga'], ['Q318305', 'Deutsche Nationalmannschaft']],
  Basketball: [['Q155223', 'NBA']],
};
/** Was die meisten zuerst suchen. Alles andere folgt in der Reihenfolge der Konfiguration. */
const FIRST = ['bl1', 'bl2', 'bl3', 'regio-bayern', 'regio-nord', 'regio-nordost', 'regio-west', 'regio-suedwest', 'bl1-frauen', 'at1'];
const place = (key: string) => (FIRST.indexOf(key) + 1 || FIRST.length + 1);

export const fold = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export interface SportEntry { id: string; name: string; leagues: Index['leagues']; series: SeriesInfo[]; more: [string, string][]; url: string }

/** Die Sportarten der Favoriten stehen vorn, darin die Ligen der Favoriten. */
export function catalog(index: Index | null, followed: string[]): SportEntry[] {
  const all = index?.leagues ?? [];
  const mine = (l: Index['leagues'][number]) => followed.includes(l.key) || l.teams.some((t) => followed.includes(t.slug));
  const names = [...new Set([...all.map((l) => SPORT_NAMES[l.sport]), ...SERIES.map((x) => x.sport)])].filter(Boolean);
  const own = followed.map((f) => SERIES.find((x) => x.key === f)?.sport ?? SPORT_NAMES[all.find((l) => l.key === f || l.teams.some((t) => t.slug === f))?.sport as keyof typeof SPORT_NAMES]);
  const rank = (n: string) => (own.includes(n) ? own.indexOf(n) : own.length);
  return names.sort((a, b) => rank(a) - rank(b)).map((name) => {
    const leagues = all.filter((l) => SPORT_NAMES[l.sport] === name).sort((a, b) => Number(mine(b)) - Number(mine(a)) || Number(!!a.cup) - Number(!!b.cup) || place(a.key) - place(b.key));
    const series = SERIES.filter((x) => x.sport === name);
    const more = MORE[name] ?? [];
    const id = fold(name).replaceAll(' ', '-');
    // Gibt es nur eines, führt die Sportart direkt dorthin.
    const url = leagues.length + series.length + more.length > 1 ? `#/sportart/${id}` : leagues.length ? `#/liga/${leagues[0].key}/aktuell` : `#/sport/${series[0].key}/aktuell`;
    return { id, name, leagues, series, more, url };
  });
}
