import { useEffect, useMemo, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { counts, sideOf } from '../../lib/table';
import { scheduleStrength, teamValues, type Split, type Values } from '../../lib/teamstats';
import { GOALIE, SCORER, SKATER, teamMetrics, type Entity, type Kind, type Metric } from '../../lib/metrics';

const BASE: string = import.meta.env.VITE_DATA_URL || './data';

export interface PlayerInfo { id: string; name: string; first: string; last: string; team: string; no: number | null; pos: 'G' | 'D' | 'F'; born: string; nation: string }
type Table = Record<string, number[]>;
interface StatsFile {
  xgScale: number;
  cols: { p: string[]; k: string[]; t: string[]; l: string[] };
  splits: Record<Split, { p: Table; k: Table; t: Table }>;
  lines: Record<string, { ids: string[]; gp: number; v: number[] }[]>;
}
export type Cells = Record<string, [number, number]>;
interface ShotFile { p: Record<string, Cells>; t: Record<string, Cells>; a: Record<string, Cells> }
export interface Rich { stats: StatsFile; players: PlayerInfo[]; shots: ShotFile }

/* Ausführliche Daten gibt es bisher nur für die DEL. */
const RICH = new Set(['del']);
const cache = new Map<string, { at: number; data: Promise<Rich> }>();
function fetchRich(key: string): Promise<Rich> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 6e4) return hit.data;
  const get = async (f: string) => {
    const r = await fetch(`${BASE}/${f}/${key}.json?t=${Math.floor(Date.now() / 6e5)}`);
    if (!r.ok) throw new Error(`${f}: ${r.status}`);
    return r.json();
  };
  const data = Promise.all([get('stats'), get('players'), get('shots')]).then(([stats, p, shots]) => ({ stats, players: p.players, shots }));
  cache.set(key, { at: Date.now(), data });
  data.catch(() => cache.delete(key));
  return data;
}

/** undefined: lädt noch, null: gibt es für diese Liga nicht oder ist nicht erreichbar */
export function useRich(league: League): Rich | null | undefined {
  const [rich, setRich] = useState<Rich | null | undefined>(RICH.has(league.key) ? undefined : null);
  useEffect(() => {
    if (!RICH.has(league.key)) return;
    let on = true;
    fetchRich(league.key).then((r) => on && setRich(r), () => on && setRich(null));
    return () => { on = false; };
  }, [league.key]);
  return rich;
}

const SCALED = ['ixg', 'xgf', 'xga', 'xgf5', 'xga5', 'offxgf', 'offxga'];
export function unpack(cols: string[], row: number[], scale: number): Values {
  const v: Values = {};
  cols.forEach((c, i) => { v[c] = SCALED.includes(c) ? row[i] * scale : row[i]; });
  return v;
}

export interface Pool { kind: Kind; metrics: Metric[]; list: Entity[] }

export function teamPool(league: League, rich: Rich | null, split: Split): Pool {
  return {
    kind: 't',
    metrics: teamMetrics(league.sport).filter((m) => rich || league.sport === 'football' || m.group === 'Ergebnisse'),
    list: league.teams.map((t) => {
      const row = rich?.stats.splits[split].t[t.slug];
      const values = { ...(row && unpack(rich!.stats.cols.t, row, rich!.stats.xgScale)), ...teamValues(league, t.slug, split) };
      const rest = split === 'all' ? scheduleStrength(league, t.slug) : null;
      if (rest != null) values.rest = rest;
      return { id: t.slug, name: t.short, team: t.slug, values };
    }),
  };
}

export function skaterPool(rich: Rich, split: Split, pos?: 'D' | 'F'): Pool {
  const { cols, splits, xgScale } = rich.stats;
  return { kind: 'p', metrics: SKATER, list: people(rich, (p) => p.pos !== 'G' && (!pos || p.pos === pos), splits[split].p, cols.p, xgScale) };
}
export function goaliePool(rich: Rich, split: Split): Pool {
  const { cols, splits, xgScale } = rich.stats;
  return { kind: 'k', metrics: GOALIE, list: people(rich, (p) => p.pos === 'G', splits[split].k, cols.k, xgScale) };
}
const people = (rich: Rich, ok: (p: PlayerInfo) => boolean, table: Table, cols: string[], scale: number): Entity[] =>
  rich.players.filter((p) => ok(p) && table[p.id]).map((p) => ({ id: p.id, name: p.name, team: p.team, pos: p.pos, values: unpack(cols, table[p.id], scale) }));

/** Torschützen aus der Torfolge, für Ligen ohne Spielerdaten. */
export function scorerPool(league: League): Pool {
  const by = new Map<string, Entity>();
  const total = new Map<string, number>();
  for (const m of league.matches) {
    if (!counts(m)) continue;
    for (const side of ['home', 'away'] as const) total.set(m[side], (total.get(m[side]) ?? 0) + (side === 'home' ? m.hs! : m.as!));
    const here = new Map<string, number>();
    for (const g of m.goals) {
      if (!g.name || !g.side || g.note?.includes('Eigentor')) continue;
      const team = m[g.side], id = `${team}/${g.name}`;
      const e = by.get(id) ?? by.set(id, { id, name: g.name, team, values: { g: 0, games: 0, multi: 0, team: 0, pen: 0, open: 0, late: 0 } }).get(id)!;
      e.values.g++;
      if (g.note?.includes('Elfmeter')) e.values.pen++;
      if (Math.abs(g.hs - g.as) === 1 && (g.hs > g.as) === (sideOf(m, team) === 'home')) e.values.open++;
      if ((g.minute ?? 0) > 75) e.values.late++;
      here.set(id, (here.get(id) ?? 0) + 1);
    }
    for (const [id, n] of here) { by.get(id)!.values.games++; if (n > 1) by.get(id)!.values.multi++; }
  }
  for (const e of by.values()) e.values.team = total.get(e.team) ?? 0;
  return { kind: 'p', metrics: SCORER, list: [...by.values()] };
}

export const usePool = (make: () => Pool, deps: unknown[]) => useMemo(make, deps);
export const groupsOf = (metrics: Metric[]) => [...new Set(metrics.map((m) => m.group))];
