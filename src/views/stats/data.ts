import { useEffect, useState } from 'preact/hooks';
import type { League, Team } from '../../lib/types';
import { counts, sideOf } from '../../lib/table';
import { scheduleStrength, teamValues, type Split, type Values } from '../../lib/teamstats';
import { GOALIE, SCORER, SKATER, teamMetrics, type Entity, type Kind, type Metric } from '../../lib/metrics';

const BASE: string = import.meta.env.VITE_DATA_URL || './data';

export interface PlayerInfo { id: string; name: string; first: string; last: string; team: string; no: number | null; pos: 'G' | 'D' | 'F'; born: string; nation: string }
type Table = Record<string, number[]>;
interface StatsFile {
  season: number;
  xgScale: number;
  cols: { p: string[]; k: string[]; t: string[]; l: string[] };
  splits: Record<Split, { p: Table; k: Table; t: Table }>;
  lines: Record<string, { ids: string[]; gp: number; v: number[] }[]>;
  /** nur in abgeschlossenen Saisons */
  teams?: Team[];
  results?: Record<Split, Record<string, Values>>;
}
interface Career { cols: { p: string[]; k: string[] }; seasons: { season: number; xgScale: number; p: CareerRows; k: CareerRows }[] }
type CareerRows = Record<string, { team: string; v: number[] }>;
export type Cells = Record<string, [number, number]>;
interface ShotFile { p: Record<string, Cells>; t: Record<string, Cells>; a: Record<string, Cells> }
export interface Rich { stats: StatsFile; players: PlayerInfo[]; shots: ShotFile }

/* Ausführliche Daten gibt es bisher nur für die DEL. */
const RICH = new Set(['del']);
const cache = new Map<string, { at: number; data: Promise<any> }>();
function cached<T>(key: string, make: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 6e4) return hit.data;
  const data = make();
  cache.set(key, { at: Date.now(), data });
  data.catch(() => cache.delete(key));
  return data;
}
async function file(path: string) {
  const r = await fetch(`${BASE}/${path}.json?t=${Math.floor(Date.now() / 6e5)}`);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}
/* Vereine, die heute nicht mehr in der Liga spielen */
const former = new Map<string, Team>();
export const teamIn = (league: League, slug: string) => league.teams.find((t) => t.slug === slug) ?? former.get(slug);

/** Eine Saison mit allen Werten, ohne Jahr die laufende. */
export const fetchRich = (key: string, year?: number): Promise<Rich> => {
  const name = year ? `${key}-${year}` : key;
  return cached(name, async () => {
    const [stats, p, shots] = await Promise.all([file(`stats/${name}`), file(`players/${name}`), file(`shots/${name}`)]);
    for (const t of stats.teams ?? []) former.set(t.slug, t);
    return { stats, players: p.players, shots };
  });
};
export const fetchCareer = (key: string): Promise<Career> => cached(`career/${key}`, () => file(`career/${key}`));
export function useCareer(league: League): Career | null {
  const [career, setCareer] = useState<Career | null>(null);
  useEffect(() => {
    let on = true;
    if (RICH.has(league.key)) fetchCareer(league.key).then((c) => on && setCareer(c), () => {});
    return () => { on = false; };
  }, [league.key]);
  return career;
}
export const seasonName = (y: number) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;

/** Zusätzliche Saisons für den Vergleich über Jahre. */
export function useSeasons(league: League, years: number[]): Map<number, Rich> {
  const [have, setHave] = useState<Map<number, Rich>>(new Map());
  useEffect(() => {
    let on = true;
    for (const y of years) if (!have.has(y)) fetchRich(league.key, y).then((r) => on && setHave((h) => new Map(h).set(y, r)), () => {});
    return () => { on = false; };
  }, [years.join(), league.key]);
  return have;
}

/** Zeitraum: Teil der laufenden Saison oder eine frühere, als Jahr ihres Beginns. */
export type Period = Split | `${number}`;
const isSplit = (p: Period): p is Split => !/^\d/.test(p);
export function usePeriod(league: League, rich: Rich | null, period: Period): { rich: Rich | null; split: Split; loading: boolean } {
  const year = isSplit(period) ? 0 : Number(period);
  const [old, setOld] = useState<{ year: number; rich: Rich } | null>(null);
  useEffect(() => {
    if (!year) return;
    let on = true;
    fetchRich(league.key, year).then((r) => on && setOld({ year, rich: r }), () => {});
    return () => { on = false; };
  }, [year, league.key]);
  if (isSplit(period)) return { rich, split: period, loading: false };
  const loading = old?.year !== year;
  return { rich: loading ? rich : old!.rich, split: 'all', loading };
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
  if (rich?.stats.results) {
    const { cols, splits, xgScale, results, teams } = rich.stats;
    return { kind: 't', metrics: teamMetrics('hockey').filter((m) => m.id !== 'rest'),
      list: teams!.map((t) => ({ id: t.slug, name: t.short, team: t.slug, values: { ...unpack(cols.t, splits[split].t[t.slug], xgScale), ...results[split][t.slug] } })) };
  }
  return {
    kind: 't',
    metrics: teamMetrics(league.sport).filter((m) => rich || league.sport === 'football' || league.sport === 'basketball' || league.sport === 'american' || m.group === 'Ergebnisse'),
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

export const groupsOf = (metrics: Metric[]) => [...new Set(metrics.map((m) => m.group))];
