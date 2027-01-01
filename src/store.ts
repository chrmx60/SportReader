import { useEffect, useState } from 'preact/hooks';
import { fromOpenLiga } from './lib/openliga';
import { fixtures } from './lib/table';
import { seriesOf, type Series } from './lib/series';
import { update } from './lib/version';
import type { Index, League, Match, NewsFile, Team } from './lib/types';

const BASE: string = import.meta.env.VITE_DATA_URL || './data';
const DEFAULT = ['1860', 'aev'];

/* Auswahl der Vereine: im Gerät gespeichert, per Link teilbar (?teams=1860,aev). */
function initial(): string[] {
  const shared = new URLSearchParams(location.search).get('teams');
  if (shared) {
    const list = [...new Set(shared.split(',').filter((s) => /^[a-z0-9-]+$/.test(s)))].slice(0, 8);
    history.replaceState(null, '', location.pathname + location.hash);
    if (list.length) {
      persist(list);
      return list;
    }
  }
  try {
    const saved = JSON.parse(localStorage.getItem('teams') ?? 'null');
    if (Array.isArray(saved)) return saved;
  } catch { /* beschädigter Eintrag: Standard nehmen */ }
  return DEFAULT;
}
function persist(list: string[]) {
  try { localStorage.setItem('teams', JSON.stringify(list)); } catch { /* privater Modus */ }
}

/** Letzte bekannte Vereinsliste, damit die Karten beim Öffnen sofort dastehen. */
function cachedIndex(): Index | null {
  try { return JSON.parse(localStorage.getItem('index') ?? 'null'); } catch { return null; }
}

interface State {
  /** Kürzel von Vereinen und Sportarten, in der Reihenfolge der Startseite */
  followed: string[];
  /** Vereine, die gerade angesehen, aber nicht verfolgt werden */
  visited: string[];
  index: Index | null;
  leagues: Record<string, League>;
  series: Record<string, Series>;
  news: Record<string, NewsFile | null>;
  error: boolean;
}
const followed = initial();
let state: State = { followed, visited: [], index: cachedIndex(), leagues: {}, series: {}, news: {}, error: false };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export function useStore(): State {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, []);
  return state;
}

async function json<T>(file: string): Promise<T> {
  const res = await fetch(`${BASE}/${file}?t=${Math.floor(Date.now() / 6e4)}`);
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res.json();
}

/** Alle Wettbewerbe eines Vereins, die Liga zuerst. Ohne Liga in der App steht der Europapokal vorn. */
const keysOf = (s: State, slug: string) => (s.index?.leagues ?? []).filter((l) => l.teams.some((t) => t.slug === slug)).sort((a, b) => Number(!!a.cup) - Number(!!b.cup)).map((l) => l.key);
export const leagueKeyOf = (s: State, slug: string): string | undefined => keysOf(s, slug)[0];
export const leagueOf = (s: State, slug: string): League | undefined => s.leagues[leagueKeyOf(s, slug) ?? ''];
/** Geladene Wettbewerbe, die Liga zuerst */
export const competitionsOf = (s: State, slug: string): League[] => [...keysOf(s, slug).map((k) => s.leagues[k]), ...cupsOf(s, slug).map((k) => asLeague(s, k))].filter((l) => !!l);
/** Nationale Pokale liegen als Turnier vor, beim Verein stehen sie neben der Liga. */
const cupsOf = (s: State, slug: string) => Object.entries(s.index?.cups ?? {}).filter(([, slugs]) => slugs.includes(slug)).map(([k]) => k);
function asLeague(s: State, key: string): League | undefined {
  const { cup, updatedAt } = s.series[key] ?? {};
  const info = seriesOf(key);
  return cup && info ? { key, name: info.name, short: info.short, cup: true, provider: 'openligadb', season: cup.season, updatedAt: updatedAt!, zones: [], adjustments: {}, sport: cup.sport, teams: cup.teams, matches: cup.matches } : undefined;
}
export const teamOf = (s: State, slug: string): Team | undefined =>
  s.index?.leagues.flatMap((l) => l.teams).find((t) => t.slug === slug);

/** Liga oder Sportart und News dazu laden. Bereits Geladenes wird nur bei `force` erneuert. */
async function load(slugs: string[], force: boolean) {
  const keys = [...new Set(slugs.flatMap((s) => keysOf(state, s)))];
  await Promise.all([
    ...keys.filter((k) => force || !state.leagues[k]).map(async (k) => {
      const l = await json<League>(`league-${k}.json`);
      set({ leagues: { ...state.leagues, [k]: l } });
    }),
    ...[...new Set(slugs.flatMap((s) => (seriesOf(s) ? [s] : cupsOf(state, s))))].filter((s) => force || !state.series[s]).map(async (s) => {
      // Fehlt ein Pokal, steht der Verein trotzdem da.
      const data = await json<Series>(`sport/${s}.json`).catch((e) => { if (slugs.includes(s)) throw e; });
      if (data) set({ series: { ...state.series, [s]: data } });
    }),
    ...slugs.filter((s) => force || !(s in state.news)).map(async (s) => {
      const n = await json<NewsFile>(`news/${s}.json`).catch(() => state.news[s] ?? null);
      set({ news: { ...state.news, [s]: n } });
    }),
  ]);
}

export async function refresh() {
  try {
    const index = await json<Index>('index.json');
    set({ index });
    try { localStorage.setItem('index', JSON.stringify(index)); } catch { /* privater Modus */ }
    const known = state.followed.filter((s) => teamOf(state, s) || seriesOf(s));
    if (known.length !== state.followed.length) follow(known);
    await load([...state.followed, ...state.visited], true);
    set({ error: false });
    await pollLive();
  } catch {
    set({ error: true });
  }
}

/** Beim Öffnen eines Vereins aufrufen, auch wenn er nicht verfolgt wird. */
export function visit(slug: string) {
  if (!state.followed.includes(slug) && !state.visited.includes(slug)) set({ visited: [...state.visited, slug].slice(-6) });
  if (state.index) load([slug], false).catch(() => set({ error: true }));
}
/** News beider Vereine eines Spiels nachladen. */
export const loadNews = (slugs: string[]) => void load(slugs, false).catch(() => {});
/** Liga laden, ohne einen Verein zu öffnen (Suche, Vergleiche). */
export function visitLeague(key: string) {
  const first = state.index?.leagues.find((l) => l.key === key)?.teams[0];
  if (first && !state.leagues[key]) load([first.slug], false).catch(() => set({ error: true }));
}

export function follow(list: string[]) {
  persist(list);
  set({ followed: list });
}
export function toggle(slug: string) {
  const on = state.followed.includes(slug);
  follow(on ? state.followed.filter((s) => s !== slug) : [...state.followed, slug]);
  if (!on) load([slug], false).catch(() => set({ error: true }));
}
export const shareUrl = () => `${location.origin}${location.pathname}?teams=${state.followed.join(',')}`;

/** Laufende Spiele eines Turniers, höchstens acht auf einmal. */
async function pollCup(slug: string) {
  const running = (state.series[slug]?.cup?.matches ?? []).filter(inWindow).slice(0, 8);
  const fresh = new Map<string, Match>();
  await Promise.all(running.map(async (m) => {
    try {
      const raw = fromOpenLiga(await (await fetch(`https://api.openligadb.de/getmatchdata/${m.id.slice(1)}`)).json());
      fresh.set(m.id, { ...raw, home: m.home, away: m.away });
    } catch { /* nächster Versuch in einer Minute */ }
  }));
  const series = state.series[slug];
  if (fresh.size && series.cup) set({ series: { ...state.series, [slug]: { ...series, cup: { ...series.cup, matches: series.cup.matches.map((m) => fresh.get(m.id) ?? m) } } } });
}

/* Laufende Spiele der eigenen Vereine direkt bei OpenLigaDB nachfragen. */
const inWindow = (m: Match) => {
  const age = Date.now() - Date.parse(m.utc);
  return m.status !== 'final' && m.id.startsWith('o') && age > -60e3 && age < 5 * 3600e3;
};
async function pollLive() {
  const all = [...state.followed, ...state.visited];
  await Promise.all([...new Set([...all, ...all.flatMap((s) => cupsOf(state, s))])].map(pollCup));
  for (const slug of [...state.followed, ...state.visited]) {
    const { league, match } = fixtures(competitionsOf(state, slug), slug).find((f) => f.league.key in state.leagues && inWindow(f.match)) ?? {};
    if (!league || !match) continue;
    try {
      const res = await fetch(`https://api.openligadb.de/getmatchdata/${match.id.slice(1)}`);
      const raw = fromOpenLiga(await res.json());
      const next: Match = { ...raw, home: match.home, away: match.away };
      const current = state.leagues[league.key];
      set({ leagues: { ...state.leagues, [league.key]: { ...current, matches: current.matches.map((m) => (m.id === match.id ? next : m)) } } });
    } catch { /* nächster Versuch in einer Minute */ }
  }
}

export function start() {
  refresh();
  let minutes = 0;
  setInterval(() => {
    if (document.hidden) return;
    minutes++;
    if (minutes % 5 === 0) { update(false); refresh(); }
    else pollLive();
  }, 60e3);
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (Date.now() - hiddenAt > 60e3) update(true).then((reloads) => { if (!reloads) refresh(); });
  });
}
