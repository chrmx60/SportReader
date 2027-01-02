import type { Match } from './types';

/* Laufende Spiele bei TheSportsDB. Wird von der App und vom Dienst für Mitteilungen benutzt. */

export type LiveState = Pick<Match, 'id' | 'utc' | 'decided'> & { status: 'live' | 'final'; hs: number; as: number };
const OVER: Record<string, Match['decided']> = { FT: null, AOT: 'OT', AET: 'OT', AP: 'SO', PEN: 'SO', 'Match Finished': null };
const LONGEST: Record<string, number> = { Soccer: 3, 'Ice Hockey': 4 };
/** Spieltag bei TheSportsDB. Das Spielende trägt die Quelle oft lange nicht ein, dann zählt der letzte Stand nach der längsten üblichen Dauer. */
export const fromRound = (events: any[], now: number): LiveState[] => events.flatMap((e) => {
  const utc = `${(e.strTimestamp ?? '').slice(0, 19)}Z`;
  const [hs, as] = [e.intHomeScore, e.intAwayScore].map((n) => (n == null || n === '' ? NaN : Number(n)));
  const age = now - Date.parse(utc);
  if (!(hs >= 0 && as >= 0 && age >= 0) || e.strPostponed === 'yes' || /^(NS|PST|CANC|ABD|SUSP|Postponed)$/.test(e.strStatus)) return [];
  const over = e.strStatus in OVER;
  return { id: `s${e.idEvent}`, utc, hs, as, decided: OVER[e.strStatus] ?? null, status: over || age > (LONGEST[e.strSport] ?? 5) * 36e5 ? 'final' as const : 'live' as const };
});
