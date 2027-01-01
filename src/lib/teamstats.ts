import type { League, Match } from './types';
import { counts, matchesOf, pointsFor, sideOf } from './table.ts';

export type Split = 'all' | 'home' | 'away' | 'last10';
export type Values = Record<string, number>;

/** Zählwerte eines Vereins allein aus Ergebnissen und Torfolge. Gilt für jede Liga. */
export function teamValues(league: League, slug: string, split: Split = 'all'): Values {
  let games = matchesOf(league, slug).filter(counts);
  if (split === 'home' || split === 'away') games = games.filter((m) => sideOf(m, slug) === split);
  if (split === 'last10') games = games.slice(-10);
  const v: Values = { m: games.length, pts: 0, wins: 0, gf: 0, ga: 0, clean: 0, blank: 0, big: 0, close: 0, closew: 0, over: 0, both: 0,
    q1: 0, q2: 0, q3: 0, q4: 0, split: 0, halfled: 0, halfledw: 0, halfbehind: 0, halfbehindw: 0,
    timed: 0, led: 0, ledw: 0, behind: 0, behindp: 0, half1: 0, half2: 0, late: 0, latea: 0 };
  for (const m of games) {
    const side = sideOf(m, slug);
    const [own, other] = side === 'home' ? [m.hs!, m.as!] : [m.as!, m.hs!];
    const points = pointsFor(m, side, league);
    v.pts += points; v.gf += own; v.ga += other;
    if (own > other) v.wins++;
    if (!other) v.clean++;
    if (!own) v.blank++;
    const [far, near] = league.sport === 'basketball' ? [15, 5] : league.sport === 'american' ? [17, 8] : [3, 1];
    if (own - other >= far) v.big++;
    if (Math.abs(own - other) <= near && own !== other) { v.close++; if (own > other) v.closew++; }
    if (own + other > 2) v.over++;
    if (own && other) v.both++;
    if ((league.sport === 'basketball' || league.sport === 'american') && m.periods) quarters(v, m.periods, side, own > other);
    if (league.sport === 'football') timeline(v, m, side, points);
  }
  return v;
}

/** Punkteabstand je Viertel und was aus dem Stand zur Pause wurde. */
function quarters(v: Values, periods: [number, number][], side: 'home' | 'away', won: boolean) {
  const diff = periods.map(([h, a]) => (side === 'home' ? h - a : a - h));
  v.split++;
  diff.slice(0, 4).forEach((d, i) => { v[`q${i + 1}`] += d; });
  const half = diff[0] + diff[1];
  if (half > 0) { v.halfled++; if (won) v.halfledw++; }
  if (half < 0) { v.halfbehind++; if (won) v.halfbehindw++; }
}

/** Nur Spiele, zu denen jedes Tor mit Minute und Seite bekannt ist. */
function timeline(v: Values, m: Match, side: 'home' | 'away', points: number) {
  if (m.goals.length !== m.hs! + m.as! || m.goals.some((g) => g.minute == null || !g.side)) return;
  v.timed++;
  const first = m.goals[0];
  if (first) {
    if (first.side === side) { v.led++; v.ledw += points === 3 ? 1 : 0; }
    else { v.behind++; v.behindp += points; }
  }
  for (const g of m.goals) {
    const own = g.side === side;
    if (own) v[g.minute! <= 45 ? 'half1' : 'half2']++;
    if (g.minute! > 75) v[own ? 'late' : 'latea']++;
  }
}

/** Durchschnittliche Punkte pro Spiel der Gegner, die noch kommen. */
export function scheduleStrength(league: League, slug: string): number | null {
  const ppg = (s: string) => { const t = teamValues(league, s); return t.m ? t.pts / t.m : 0; };
  const left = matchesOf(league, slug).filter((m) => m.status === 'scheduled' || m.status === 'postponed');
  return left.length ? left.reduce((a, m) => a + ppg(m.home === slug ? m.away : m.home), 0) / left.length : null;
}
