import { isRegular } from './table.ts';
import type { Bracket, League } from './types';

export interface Series { a: string; b: string; /** Chance von a auf den Seriensieg */ p: number; score: [number, number] | null; done: boolean; winner: string }

/** Gewonnene Spiele je Serie. Zwei Vereine treffen sich je Saison höchstens in einer Serie. */
function wonGames(league: Pick<League, 'matches'>) {
  const won = new Map<string, number>();
  for (const m of league.matches) {
    if (m.status !== 'final' || isRegular(m)) continue;
    const key = m.hs! > m.as! ? `${m.home}/${m.away}` : `${m.away}/${m.home}`;
    won.set(key, (won.get(key) ?? 0) + 1);
  }
  return won;
}

/**
 * Playoffbaum mit Neusetzung nach jeder Runde. Weiter kommt, wer gewählt ist, sonst wer in der Serie führt, sonst der Favorit.
 * picks: je Runde die Vereine, die weiterkommen sollen. Die Serien stehen so, dass jede neben ihrer nächsten liegt.
 */
export function bracket(league: Pick<League, 'matches'>, { order, byes, wins, odds }: Bracket, picks: string[][] = []): Series[][] {
  const won = wonGames(league);
  const seed = new Map(order.map((s, i) => [s, i]));
  const play = (field: string[], round: number): Series[] => {
    const need = wins[round];
    const sorted = [...field].sort((x, y) => seed.get(x)! - seed.get(y)!);
    return sorted.slice(0, sorted.length / 2).map((a, i) => {
      const b = sorted[sorted.length - 1 - i];
      const x = won.get(`${a}/${b}`) ?? 0;
      const y = won.get(`${b}/${a}`) ?? 0;
      const p = odds[need][seed.get(a)!][seed.get(b)!];
      const done = Math.max(x, y) >= need;
      const pick = picks[round]?.find((s) => s === a || s === b);
      const winner = !done && pick ? pick : x !== y ? (x > y ? a : b) : p >= 0.5 ? a : b;
      return { a, b, p, score: x + y ? [x, y] : null, done, winner };
    });
  };
  const size = 2 ** (wins.length - (byes ? 1 : 0));
  const rounds: Series[][] = [play(byes ? order.slice(byes, 2 * size - byes) : order.slice(0, size), 0)];
  for (let r = 1; r < wins.length; r++) {
    const on = rounds[r - 1].map((s) => s.winner);
    rounds.push(play(r === 1 && byes ? [...order.slice(0, byes), ...on] : on, r));
  }
  for (let r = rounds.length - 2; r >= 0; r--) {
    const place = (s: Series) => rounds[r + 1].findIndex((n) => n.a === s.winner || n.b === s.winner) * 2 + (rounds[r + 1].some((n) => n.b === s.winner) ? 1 : 0);
    rounds[r].sort((s, t) => place(s) - place(t));
  }
  return rounds;
}
