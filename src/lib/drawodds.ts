import type { Draw } from './series';

/**
 * Chancen in einem Turnierbaum, allein aus der Setzliste: Je besser gesetzt, desto stärker, halbiert sich der Platz, steigt die Stärke um eins.
 * Ungesetzte zählen wie das Doppelte des letzten Setzplatzes. EDGE ist an 110 Turnieren der Saison 2026 eingestellt
 * (Chance des späteren Siegers im Mittel 6 %, bei gleichen Chancen für alle wären es 2 %).
 * Eine Wertung aus den Ergebnissen der Saison (Elo) war nicht besser.
 */
const EDGE = 0.3;
const UNSEEDED = 2;

/** Je Person die Chance, Runde für Runde zu überstehen: [erste Runde, ..., Finale], nicht gerundet. */
export function drawOdds({ players, rounds }: Draw): number[][] {
  const seeds = players.filter((p) => p.seed).length || 1;
  const strength = (i: number) => -Math.log2(players[i]?.seed ?? seeds * UNSEEDED);
  const beats = (a: number, b: number) => 1 / (1 + Math.exp(EDGE * (strength(b) - strength(a))));
  const out = players.map(() => rounds.map(() => 0));
  // Wer steht mit welcher Chance auf einem Platz? -1 ist jemand, der noch nicht feststeht.
  let winners: Map<number, number>[] = [];
  rounds.forEach((r, k) => {
    winners = r.matches.map((m, i) => {
      const side = (s: 0 | 1) => {
        const known = m?.p[s] ?? -1;
        return known >= 0 ? new Map([[known, 1]]) : winners[2 * i + s] ?? new Map(m ? [[-1, 1]] : []);
      };
      const two = [side(0), side(1)];
      const won = new Map<number, number>();
      if (m?.win != null) won.set(m.p[m.win], 1);
      else for (const s of [0, 1] as const) for (const [a, p] of two[s]) {
        // Freilos: niemand auf der anderen Seite
        const through = two[1 - s].size ? [...two[1 - s]].reduce((sum, [b, q]) => sum + q * beats(a, b), 0) : 1;
        won.set(a, (won.get(a) ?? 0) + p * through);
      }
      for (const [a, p] of won) if (a >= 0) out[a][k] = p;
      return won;
    });
  });
  return out;
}
