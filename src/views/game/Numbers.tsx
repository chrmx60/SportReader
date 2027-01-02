import { useState } from 'preact/hooks';
import { num } from '../../lib/format';
import type { GameFile, Part, Shot } from '../../lib/game';
import type { League, Match, Side } from '../../lib/types';
import { Info, Segments } from '../../ui/parts';
import { Rink } from './Rink';

const KEYS = ['sog', 'att', 'xg', 'slot', 'saves', 'blk', 'pim', 'ppn', 'ppg', 'fow'] as const;
type Values = Part & { /** Sekunden in Überzahl, gibt es nur fürs ganze Spiel */ pps?: number };
type Row = { /** nur fürs ganze Spiel */ whole?: boolean; label: string; of: (own: Values, other: Values) => number; show?: (v: number) => string; text?: (p: Part) => string; /** Quote: der Balken bleibt leer */ rate?: boolean };
const clock = (v: number) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`;
const pct = (v: number) => (Number.isFinite(v) ? `${num(v, 1)} %` : '–');
const GROUPS: { name: string; rows: Row[] }[] = [
  { name: 'Angriff', rows: [
    { label: 'Schüsse aufs Tor', of: (p) => p.sog },
    { label: 'Schussversuche', of: (p) => p.att },
    { label: 'Vorbeigeschossen', of: (p, o) => Math.max(0, p.att - p.sog - o.blk) },
    { label: 'Erwartete Tore', of: (p) => p.xg, show: (v) => num(v, 1) },
    { label: 'Abschlüsse aus dem Slot', of: (p) => p.slot },
    { label: 'Schussquote', of: (p, o) => ((p.sog - o.saves) / p.sog) * 100, show: pct, rate: true },
  ] },
  { name: 'Abwehr', rows: [
    { label: 'Paraden', of: (p) => p.saves },
    { label: 'Fangquote', of: (p, o) => (p.saves / o.sog) * 100, show: pct, rate: true },
    { label: 'Geblockte Schüsse', of: (p) => p.blk },
  ] },
  { name: 'Spiel', rows: [
    { label: 'Gewonnene Bullys', of: (p) => p.fow },
    { label: 'Überzahltore', of: (p) => p.ppg, text: (p) => `${p.ppg} von ${p.ppn}` },
    { label: 'Zeit in Überzahl', whole: true, of: (p) => p.pps ?? 0, show: clock },
    { label: 'Strafminuten', of: (p) => p.pim },
  ] },
];

/** Alle Teamwerte mit Schusskarte, ganz oder je Drittel. */
export function Numbers({ game, shots, match: m, league, own }: { game: GameFile; shots: Shot[] | null; match: Match; league: League; own: string }) {
  const [which, setWhich] = useState('all');
  const scale = game.scale ?? 1;
  const read = (s: Side): Values => {
    const t = Object.fromEntries(game.cols.t.map((c, i) => [c, game[s].t[i]]));
    return { sog: t.sog, att: t.att, xg: t.xgf, slot: t.slot, saves: 0, blk: t.blk, pim: t.pim, ppn: t.ppn, ppg: t.ppg, pps: t.pps, fow: t.fow };
  };
  const parts = game.parts ?? [];
  const pick = (s: Side): Values => {
    const p = which !== 'all' ? { ...parts[Number(which)][s] } : parts.length ? { ...read(s), saves: parts.reduce((a, x) => a + x[s].saves, 0) } : read(s);
    for (const k of KEYS) p[k] ??= 0;
    return { ...p, xg: p.xg * scale };
  };
  const [h, a] = [pick('home'), pick('away')];
  const side: Side = m.home === own ? 'home' : 'away';
  const inPart = (s: Shot) => which === 'all' || (s.time > 3600 ? 3 : Math.max(0, Math.ceil(s.time / 1200) - 1)) === Number(which);
  const short = (slug: string) => league.teams.find((t) => t.slug === slug)?.short ?? '';
  return (
    <section>
      <div class="section-head"><h2>Statistik</h2>
        <Info title="Puckbesitz"><p>Die DEL veröffentlicht keinen Puckbesitz. Am nächsten kommen ihm die Schussversuche: Wer öfter schießt, hat meist auch öfter den Puck.</p><p>Erwartete Tore schätzen für jeden Schuss, wie oft er im Schnitt ins Tor geht. Der Slot ist die Zone direkt vor dem Tor.</p></Info>
      </div>
      {parts.length > 1 && <Segments label="Abschnitt" value={which} onChange={setWhich} options={[{ value: 'all', label: 'Gesamt' }, ...parts.map((_, i) => ({ value: String(i), label: i === 3 ? 'Verl.' : `${i + 1}.` }))]} />}
      {shots && shots.length > 0 && <Rink shots={shots.filter(inPart)} own={side} names={{ home: short(m.home), away: short(m.away) }} scale={scale} />}
      {GROUPS.filter((g) => parts.length || g.name !== 'Abwehr').map((g) => (
        <div key={g.name} class="duel-group"><h3>{g.name}</h3><dl class="duel-stats">{g.rows.filter((r) => (parts.length || !r.rate) && (which === 'all' || !r.whole)).map((r) => {
          const [x, y] = [r.of(h, a), r.of(a, h)];
          const text = (v: number, p: Part) => r.text?.(p) ?? (r.show ?? String)(v);
          return (
            <div key={r.label}>
              <dd>{text(x, h)}</dd><dt>{r.label}</dt><dd>{text(y, a)}</dd>
              {!r.rate && <span class={`split ${side}`} aria-hidden="true">{x + y > 0 && <><i style={{ flexGrow: x }} /><i style={{ flexGrow: y }} /></>}</span>}
            </div>
          );
        })}</dl></div>
      ))}
    </section>
  );
}
