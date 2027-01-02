import { roundOf } from './cup.ts';
import { day } from './format.ts';
import { isDivided, place } from './divisions.ts';
import { fixtures, type Fixture } from './table.ts';
import type { League, Match } from './types';

/** Läuft oder ist heute. Spiele aus Übersee laufen über Mitternacht weiter. */
export const isToday = (m: Match, now = new Date()) => m.status === 'live' || (m.status !== 'postponed' && day(m.utc, false, now) === 'Heute');

/** Ein Spiel eines Favoriten, `own` ist der Favorit. */
export type Game = Fixture & { own: string };

/** Das Spiel, das gerade zählt: läuft, kommt heute, war heute, kommt als Nächstes. */
export function mainGame(games: Game[], now = new Date()): Game | undefined {
  const rank = ({ match: m }: Game) => (m.status === 'live' ? 0 : isToday(m, now) ? (m.status === 'scheduled' ? 1 : 2) : m.status === 'scheduled' ? 3 : 4);
  return games.filter((g) => rank(g) < 4).sort((a, b) => rank(a) - rank(b) || a.match.utc.localeCompare(b.match.utc))[0];
}

/** Startseite: das große Spiel, die übrigen Spiele von heute und je Verein, was darüber hinaus wichtig ist. */
export function agenda(clubs: { slug: string; leagues: League[] }[], others: League[], now = new Date()) {
  const games = clubs.flatMap(({ slug, leagues }) => fixtures(leagues, slug).map((f) => ({ ...f, own: slug })));
  const main = mainGame(games, now);
  const mine = new Map(games.map((g) => [g.match.id, g.own]));
  const order = (m: Match) => (m.status === 'live' ? 0 : m.status === 'scheduled' ? 1 : 2);
  const leagues = [...new Map([...clubs.flatMap((c) => c.leagues), ...others].map((l) => [l.key, l])).values()];
  const today = leagues.flatMap((league) => league.matches.filter((m) => m.id !== main?.match.id && isToday(m, now)).map((match) => ({ match, league, own: mine.get(match.id) })))
    .sort((a, b) => order(a.match) - order(b.match) || Number(!!b.own) - Number(!!a.own) || a.match.utc.localeCompare(b.match.utc));
  const shown = new Set([main?.match.id, ...today.map((g) => g.match.id)]);
  const rest = new Map(clubs.map(({ slug }) => {
    const list = games.filter((g) => g.own === slug && !shown.has(g.match.id));
    const last = list.findLast((g) => g.match.status === 'final'), next = list.find((g) => g.match.status === 'scheduled');
    // Ist das nächste Spiel schon zu sehen, zählt das letzte. Ein frisches Ergebnis steht immer da.
    const seen = games.some((g) => g.own === slug && shown.has(g.match.id) && g.match.status !== 'final');
    const fresh = last && now.getTime() - Date.parse(last.match.utc) < 3 * 864e5;
    return [slug, [(seen || fresh || !next) && last, !seen && next].filter((g) => !!g)] as const;
  }));
  return { main, today, rest };
}

/** Platz in der Tabelle, sonst Wettbewerb und Runde: im Pokal sagt der Platz nichts. */
export function standing(league: League, slug: string): string {
  if (league.cup || league.stages) return '';
  const row = place(league, slug);
  return row?.played ? `Platz ${row.rank}${isDivided(league) ? ' der Division' : ''}` : '';
}
export const occasion = (g: Pick<Game, 'match' | 'league'>) => (g.league.cup ? [g.league.short ?? g.league.name, /^\d+\. Spieltag$/.test(roundOf(g.match)) ? '' : roundOf(g.match)].filter(Boolean).join(', ') : '');
