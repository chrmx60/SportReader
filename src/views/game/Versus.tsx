import { num } from '../../lib/format';
import type { GameFile } from '../../lib/game';
import type { Side } from '../../lib/types';

/** Beide Teams nebeneinander, der Balken zeigt den Anteil. */
export function Versus({ game, own }: { game: GameFile; own: Side }) {
  const read = (s: Side) => Object.fromEntries(game.cols.t.map((c, i) => [c, game[s].t[i]]));
  const [h, a] = [read('home'), read('away')];
  const scale = game.scale ?? 1;
  const rows: { label: string; h: number; a: number; show?: (v: number) => string; text?: [string, string] }[] = [
    { label: 'Schüsse aufs Tor', h: h.sog, a: a.sog },
    { label: 'Erwartete Tore', h: h.xgf * scale, a: a.xgf * scale, show: (v) => num(v, 1) },
    { label: 'Abschlüsse aus dem Slot', h: h.slot, a: a.slot },
    { label: 'Überzahltore', h: h.ppg, a: a.ppg, text: [`${h.ppg} von ${h.ppn}`, `${a.ppg} von ${a.ppn}`] },
    { label: 'Gewonnene Bullys', h: h.fow, a: a.fow },
    { label: 'Geblockte Schüsse', h: h.blk, a: a.blk },
    { label: 'Strafminuten', h: h.pim, a: a.pim },
  ];
  return (
    <section><h2>Vergleich</h2>
      <dl class="duel-stats">{rows.map((r) => {
        const all = r.h + r.a;
        return (
          <div key={r.label}>
            <dd>{r.text?.[0] ?? (r.show ?? String)(r.h)}</dd><dt>{r.label}</dt><dd>{r.text?.[1] ?? (r.show ?? String)(r.a)}</dd>
            <span class={`split ${own}`} aria-hidden="true">{all > 0 && <><i style={{ flexGrow: r.h }} /><i style={{ flexGrow: r.a }} /></>}</span>
          </div>
        );
      })}</dl>
    </section>
  );
}
