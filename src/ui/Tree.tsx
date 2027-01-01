import type { ComponentChildren } from 'preact';
import type { Team } from '../lib/types';
import { Logo } from './parts';
import './tree.css';

const ROW = 44;
const GAP = 20;

export interface TreeSide { id: string; team?: Team; /** steht rechts: Siege, Tore, Chance */ value?: string; on: boolean; own?: boolean; label: string; onPick?: () => void; disabled?: boolean }
export interface TreeCell { key: string; sides: [TreeSide, TreeSide]; /** Platz in der nächsten Runde, -1 solange offen */ next: number; /** Zeile dort, in der die Linie ankommt */ into: 0 | 1; href?: string }
export interface TreeRound { name: string; cells: TreeCell[] }

/**
 * Turnierbaum, von links nach rechts. Jedes Duell steht mittig vor den beiden, aus denen es entsteht, die breiteste Runde gibt die Höhe vor.
 * `names`: Ohne Logos geht es nicht ohne Namen, dann lässt sich der Baum seitlich schieben.
 */
export function Tree({ rounds, names }: { rounds: TreeRound[]; names?: boolean }) {
  const wide = rounds.reduce((best, r, i) => (r.cells.length >= rounds[best].cells.length ? i : best), 0);
  const unit = 2 * ROW + GAP;
  const height = rounds[wide].cells.length * unit - GAP;
  const spread = (i: number, n: number) => ((i + 0.5) * (height + GAP)) / n - GAP / 2 - ROW;
  const y: number[][] = [];
  y[wide] = rounds[wide].cells.map((_, i) => i * unit);
  for (let r = wide + 1; r < rounds.length; r++) {
    y[r] = rounds[r].cells.map((_, i) => {
      const from = rounds[r - 1].cells.flatMap((c, k) => (c.next === i ? [y[r - 1][k]] : []));
      return from.length ? from.reduce((a, b) => a + b, 0) / from.length : spread(i, rounds[r].cells.length);
    });
  }
  for (let r = wide - 1; r >= 0; r--) y[r] = rounds[r].cells.map((c, i) => (c.next >= 0 ? y[r + 1][c.next] : spread(i, rounds[r].cells.length)));

  return (
    <div class={`tree${names ? ' tree-wide' : ''}`} style={{ '--rounds': rounds.length }}>
      {rounds.map((round, r) => (
        <div key={r} class="tree-round">
          <h3>{round.name}</h3>
          <div class="tree-column" style={{ height: `${height}px` }}>
            {round.cells.map((c, i) => {
              const from = y[r][i] + ROW;
              const to = c.next < 0 || r + 1 >= rounds.length ? null : y[r + 1][c.next] + (c.into ? ROW * 1.5 : ROW / 2);
              return (
                <Cell key={c.key} cell={c} top={y[r][i]}>
                  {to != null && <svg class="tree-line" style={{ top: `${Math.min(from, to) - y[r][i]}px`, height: `${Math.abs(to - from) + 1}px` }} viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true">
                    <path d={to >= from ? 'M0 0H5V10H10' : 'M0 10H5V0H10'} /></svg>}
                </Cell>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function Cell({ cell: c, top, children }: { cell: TreeCell; top: number; children: ComponentChildren }) {
  const sides = c.sides.map((s, i) => {
    const cls = `tree-side${s.on ? ' on' : ''}${s.own ? ' own' : ''}`;
    const body = s.team?.open || !s.team ? <span class="seed">{s.team?.name === 'Offen' ? '' : s.team?.name}</span>
      : <><Logo team={s.team} size={26} /><span class="name">{s.team.short}</span>{s.team.code && <span class="code">{s.team.code}</span>}<b>{s.value}</b></>;
    return s.onPick
      ? <button key={s.id} type="button" class={cls} disabled={s.disabled} aria-pressed={s.on} aria-label={s.label} onClick={s.onPick}>{body}</button>
      : <span key={i} class={cls}>{body}</span>;
  });
  const style = { top: `${top}px` };
  return c.href
    ? <a class="tree-series" style={style} href={c.href} aria-label={c.sides.map((s) => s.label).join(' gegen ')}>{sides}{children}</a>
    : <div class="tree-series" style={style}>{sides}{children}</div>;
}
