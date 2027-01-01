import { useState } from 'preact/hooks';
import type { Bracket, League } from '../lib/types';
import { bracket } from '../lib/bracket';
import { Info, Logo } from '../ui/parts';
import './playoffs.css';

const NAMES = ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale'];
const ROW = 44;
const GAP = 20;

/** Playoffbaum: Der Favorit kommt weiter, ein Tipp auf ein Team lässt dieses weiterkommen. */
export function PlayoffTree({ league, tree, own }: { league: League; tree: Bracket; own: string }) {
  const [picks, setPicks] = useState<string[][]>([]);
  const rounds = bracket(league, tree, picks);
  const team = (s: string) => league.teams.find((t) => t.slug === s)!;
  const champion = team(rounds.at(-1)![0].winner);
  const pick = (r: number, winner: string, loser: string) =>
    setPicks(rounds.map((_, i) => (i === r ? [...(picks[i] ?? []).filter((s) => s !== loser), winner] : picks[i] ?? [])));

  // Jede Serie steht mittig vor den beiden, aus denen sie entsteht. Die breiteste Runde gibt die Höhe vor.
  const wide = rounds.reduce((best, r, i) => (r.length >= rounds[best].length ? i : best), 0);
  const unit = 2 * ROW + GAP;
  const y: number[][] = [];
  y[wide] = rounds[wide].map((_, i) => i * unit);
  const into = (r: number, winner: string) => rounds[r + 1].findIndex((s) => s.a === winner || s.b === winner);
  for (let r = wide + 1; r < rounds.length; r++) {
    y[r] = rounds[r].map((_, i) => {
      const from = rounds[r - 1].flatMap((s, k) => (into(r - 1, s.winner) === i ? [y[r - 1][k]] : []));
      return from.reduce((a, b) => a + b, 0) / from.length;
    });
  }
  for (let r = wide - 1; r >= 0; r--) y[r] = rounds[r].map((s) => y[r + 1][into(r, s.winner)]);
  const height = rounds[wide].length * unit - GAP;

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
      <div class="tree" style={{ '--rounds': rounds.length }}>
        {rounds.map((round, r) => (
          <div key={r} class="tree-round">
            <h3>{r === 0 && tree.byes ? '1. Runde' : NAMES[rounds.length - 1 - r] ?? `${r + 1}. Runde`}</h3>
            <div class="tree-column" style={{ height: `${height}px` }}>
              {round.map((s, i) => {
                const next = r + 1 < rounds.length ? into(r, s.winner) : -1;
                const from = y[r][i] + ROW;
                const to = next < 0 ? from : y[r + 1][next] + (rounds[r + 1][next].a === s.winner ? ROW / 2 : ROW * 1.5);
                return (
                  <div key={s.a + s.b} class="tree-series" style={{ top: `${y[r][i]}px` }}>
                    {[s.a, s.b].map((t, k) => {
                      const first = Math.round(s.p * 100);
                      const value = s.score ? String(s.score[k]) : `${k ? 100 - first : first} %`;
                      return (
                        <button key={t} type="button" class={`${t === s.winner ? 'on' : ''}${t === own ? ' own' : ''}`} disabled={s.done} aria-pressed={t === s.winner}
                          aria-label={`${team(t).name}, ${s.score ? `${value} Siege` : value}`} onClick={() => t !== s.winner && pick(r, t, s.winner)}>
                          <Logo team={team(t)} size={26} /><span class="name">{team(t).short}</span><b>{value}</b>
                        </button>
                      );
                    })}
                    {next >= 0 && <svg class="tree-line" style={{ top: `${Math.min(from, to) - y[r][i]}px`, height: `${Math.abs(to - from) + 1}px` }} viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
                      <path d={to >= from ? 'M0 0H5V10H10' : 'M0 10H5V0H10'} /></svg>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
