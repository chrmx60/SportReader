import { useState } from 'preact/hooks';
import type { Bracket, League } from '../lib/types';
import { bracket } from '../lib/bracket';
import { Info, Logo } from '../ui/parts';
import { Tree } from '../ui/Tree';
import './playoffs.css';

const NAMES = ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale'];

/** Playoffbaum: Der Favorit kommt weiter, ein Tipp auf ein Team lässt dieses weiterkommen. */
export function PlayoffTree({ league, tree, own }: { league: League; tree: Bracket; own: string }) {
  const [picks, setPicks] = useState<string[][]>([]);
  const rounds = bracket(league, tree, picks);
  const team = (s: string) => league.teams.find((t) => t.slug === s)!;
  const champion = team(rounds.at(-1)![0].winner);
  const pick = (r: number, winner: string, loser: string) =>
    setPicks(rounds.map((_, i) => (i === r ? [...(picks[i] ?? []).filter((s) => s !== loser), winner] : picks[i] ?? [])));

  const into = (r: number, winner: string) => (r + 1 < rounds.length ? rounds[r + 1].findIndex((s) => s.a === winner || s.b === winner) : -1);

  return (
    <section>
      <div class="toolbar tree-head">
        <h2>Playoffbaum</h2>
        <span class="tree-tools">
          {picks.some((p) => p.length > 0) && <button type="button" class="text-button" onClick={() => setPicks([])}>Zurücksetzen</button>}
          <Info title="Playoffbaum">
            <p>So laufen die Playoffs, wenn die Hauptrunde wie geschätzt endet und immer der Favorit gewinnt. Genau so kommt es fast nie.</p>
            <p>Tippe auf ein Team, um es weiterkommen zu lassen. Nach jeder Runde trifft der Beste wieder auf den Schlechtesten, deshalb können sich andere Paarungen mitändern.</p>
          </Info>
        </span>
      </div>
      <p class="champion" aria-live="polite"><Logo team={champion} size={44} /><span><small>Meister</small><strong>{champion.name}</strong></span></p>
      <Tree rounds={rounds.map((round, r) => ({
        name: r === 0 && tree.byes ? '1. Runde' : NAMES[rounds.length - 1 - r] ?? `${r + 1}. Runde`,
        cells: round.map((s) => {
          const next = into(r, s.winner);
          const side = (t: string, k: number) => {
            const first = Math.round(s.p * 100);
            const value = s.score ? String(s.score[k]) : `${k ? 100 - first : first} %`;
            return { id: t, team: team(t), value, on: t === s.winner, own: t === own, disabled: s.done, label: `${team(t).name}, ${s.score ? `${value} Siege` : value}`, onPick: () => t !== s.winner && pick(r, t, s.winner) };
          };
          return { key: s.a + s.b, next, into: next >= 0 && rounds[r + 1][next].b === s.winner ? 1 as const : 0 as const, sides: [side(s.a, 0), side(s.b, 1)] as [ReturnType<typeof side>, ReturnType<typeof side>] };
        }),
      }))} />
    </section>
  );
}
