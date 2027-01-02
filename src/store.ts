import { useEffect, useState } from 'preact/hooks';
import { fromOpenLiga } from './lib/openliga';
import { fromRound } from './lib/sportsdb';
import { athleteField, FIELDS, isAthlete, type Athlete } from './lib/athletes';
import { seriesOf, type Series } from './lib/series';
import { searchNews, withLive } from './lib/live-news';
import { update } from './lib/version';
import { syncPush } from './lib/push';
import type { Index, League, Match, NewsFile, Team } from './lib/types';

const BASE: string = import.meta.env.VITE_DATA_URL || './data';
const DEFAULT = ['1860', 'aev'];

/* Auswahl der Vereine, Ligen, Sportarten und Sportler: im Gerät gespeichert, per Link teilbar (?teams=1860,aev). */
function initial(): string[] {
  const shared = new URLSearchParams(location.search).get('teams');
  if (shared) {
    const list = [...new Set(shared.split(',').filter((s) => /^[a-z0-9-]+$/.test(s)))].slice(0, 30);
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
  /** Kürzel von Vereinen, Ligen, Sportarten und Sportlern, in der Reihenfolge der Startseite */
  followed: string[];
  /** Vereine, die gerade angesehen, aber nicht verfolgt werden */
  visited: string[];
  index: Index | null;
  leagues: Record<string, League>;
  series: Record<string, Series>;
  /** null: kennt der Datenlauf nicht */
  athletes: Record<string, Athlete | null>;
  news: Record<string, NewsFile | null>;
  error: boolean;
}
const followed = initial();
let state: State = { followed, visited: [], index: cachedIndex(), leagues: {}, series: {}, athletes: {}, news: {}, error: false };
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

/** Eine Liga steht für sich selbst. Sonst alle Wettbewerbe eines Vereins, die Liga zuerst, nach einem Auf- oder Abstieg die neue. Ohne Liga in der App steht der Europapokal vorn. */
const keysOf = (s: State, slug: string) => (s.index?.leagues ?? []).filter((l) => l.key === slug || l.teams.some((t) => t.slug === slug)).sort((a, b) => Number(!!a.cup) - Number(!!b.cup) || (b.season ?? 0) - (a.season ?? 0)).map((l) => l.key);
/** Spielt der Verein gerade irgendwo, wo die App zusieht? */
export const competing = (s: State, slug: string) => keysOf(s, slug).length + cupsOf(s, slug).length > 0;
export const leagueKeyOf = (s: State, slug: string): string | undefined => keysOf(s, slug)[0];
export const leagueOf = (s: State, slug: string): League | undefined => s.leagues[leagueKeyOf(s, slug) ?? ''];
/** Geladene Wettbewerbe, die Liga zuerst */
export const competitionsOf = (s: State, slug: string): League[] => [...keysOf(s, slug).map((k) => s.leagues[k]), ...cupsOf(s, slug).map((k) => asLeague(s, k))].filter((l) => !!l);
/** Nationale Pokale liegen als Turnier vor, beim Verein stehen sie neben der Liga. */
const cupsOf = (s: State, slug: string) => Object.entries(s.index?.cups ?? {}).filter(([, slugs]) => slugs.includes(slug)).map(([k]) => k);
/** Turnier aus config/series.json in der Form einer Liga */
export function asLeague(s: State, key: string): League | undefined {
  const { cup, updatedAt } = s.series[key] ?? {};
  const info = seriesOf(key);
  return cup && info ? { key, name: info.name, short: info.short, cup: true, provider: 'openligadb', season: cup.season, updatedAt: updatedAt!, zones: [], adjustments: {}, sport: cup.sport, teams: cup.teams, matches: cup.matches } : undefined;
}
/** Name der Liga, auch bevor sie geladen ist */
export const leagueNameOf = (s: State, slug: string) => s.index?.leagues.find((l) => l.key === leagueKeyOf(s, slug))?.name ?? '';
export const teamOf = (s: State, slug: string): Team | undefined =>
  [...(s.index?.leagues.flatMap((l) => l.teams) ?? []), ...(s.index?.former ?? [])].find((t) => t.slug === slug);

/** Nach fünf Minuten gilt Geladenes beim nächsten Öffnen als alt. */
const loadedAt = new Map<string, number>();
const old = (file: string) => Date.now() - (loadedAt.get(file) ?? 0) > 5 * 60e3;

async function loadLeague(k: string) {
  const l = await json<League>(`league-${k}.json`);
  loadedAt.set(k, Date.now());
  set({ leagues: { ...state.leagues, [k]: { ...l, matches: withLatest(l.matches, l.updatedAt) } } });
}
/** Sportler, deren Datei fehlt, sind kein Fehler: Wer lange nichts gewinnt, fällt aus den Ergebnissen. */
async function loadAthlete(slug: string) {
  const res = await fetch(`${BASE}/athletes/${slug}.json?t=${Math.floor(Date.now() / 6e4)}`);
  if (!res.ok && res.status !== 404) throw new Error(`${slug}: ${res.status}`);
  const athlete: Athlete | null = res.ok ? await res.json().catch(() => null) : null;
  loadedAt.set(slug, Date.now());
  set({ athletes: { ...state.athletes, [slug]: athlete } });
}
/** Wertungen und nächste Termine eines Sportlers stehen bei seiner Sportart. */
const seriesFor = (slug: string) => (isAthlete(slug) ? FIELDS[athleteField(slug)]?.series ?? [] : seriesOf(slug) ? [slug] : cupsOf(state, slug));
/** Liga oder Sportart und News dazu laden. Was noch frisch ist, wird nur bei `force` erneuert. */
async function load(slugs: string[], force: boolean, news = true) {
  const keys = [...new Set(slugs.flatMap((s) => keysOf(state, s)))];
  await Promise.all([
    ...keys.filter((k) => force || old(k)).map(loadLeague),
    ...slugs.filter((s) => isAthlete(s) && (force || old(s))).map(loadAthlete),
    ...[...new Set(slugs.flatMap(seriesFor))].filter((s) => force || old(s)).map(async (s) => {
      // Fehlt ein Pokal, steht der Verein trotzdem da.
      const data = await json<Series>(`sport/${s}.json`).catch((e) => { if (slugs.includes(s)) throw e; });
      if (data) loadedAt.set(s, Date.now());
      if (data) set({ series: { ...state.series, [s]: data.cup ? { ...data, cup: { ...data.cup, matches: withLatest(data.cup.matches, data.updatedAt) } } : data } });
    }),
    // Eigene News zu einem Sportler sucht erst seine Seite, bis dahin zählen die der Sportart.
    ...(news ? [...new Set(slugs.flatMap((s) => (isAthlete(s) ? seriesFor(s) : [s])))] : []).filter((s) => force || !(s in state.news)).map(async (s) => {
      const n = await json<NewsFile>(`news/${s}.json`).catch(() => state.news[s] ?? null);
      set({ news: { ...state.news, [s]: withLive(s, n) } });
    }),
  ]);
}

/** Jetzt nach neuen News suchen statt auf den nächsten Datenlauf zu warten. */
export async function pullNews(slug: string) {
  await searchNews(slug, () => json(`sources/${slug}.json`));
  set({ news: { ...state.news, [slug]: withLive(slug, state.news[slug] ?? null) } });
}

/** Lädt alles neu, was gerade gebraucht wird. Gibt zurück, ob es geklappt hat. */
export async function refresh(): Promise<boolean> {
  try {
    const index = await json<Index>('index.json');
    set({ index });
    try { localStorage.setItem('index', JSON.stringify(index)); } catch { /* privater Modus */ }
    await load([...state.followed, ...state.visited], true);
    set({ error: false });
    await pollLive();
    return true;
  } catch {
    set({ error: true });
    return false;
  }
}

/** Beim Öffnen eines Vereins aufrufen, auch wenn er nicht verfolgt wird. */
export function visit(slug: string) {
  if (!state.followed.includes(slug) && !state.visited.includes(slug)) set({ visited: [...state.visited, slug].slice(-6) });
  if (state.index) load([slug], false).then(pollLive, () => set({ error: true }));
}
/** Nur Tabelle und Spiele, für Zeilen in der Suche. */
export const peek = (slugs: string[]) => void load(slugs, false, false).catch(() => {});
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
  syncPush(list);
}
export function toggle(slug: string) {
  const on = state.followed.includes(slug);
  follow(on ? state.followed.filter((s) => s !== slug) : [...state.followed, slug]);
  if (!on) load([slug], false).catch(() => set({ error: true }));
}
export const shareUrl = () => `${location.origin}${location.pathname}?teams=${state.followed.join(',')}`;

/** Stand eines Spiels. Der Termin aus dem Datenlauf gilt, bei OpenLigaDB fehlt in den Regionalligen oft die genaue Zeit. */
const ask = async (m: Match) => {
  const raw = await (await fetch(`https://api.openligadb.de/getmatchdata/${m.id.slice(1)}`)).json();
  return fromOpenLiga({ ...raw, matchDateTimeUTC: m.utc });
};
/** Zuletzt abgefragter Stand je Spiel. Der Datenlauf ist oft älter, sonst spränge die Livetabelle beim Neuladen zurück. */
const latest = new Map<string, { at: number; match: Match }>();
const withLatest = (matches: Match[], updatedAt: string) => matches.map((m) => {
  const l = latest.get(m.id);
  return l && m.status !== 'final' && l.at > Date.parse(updatedAt) ? l.match : m;
});
/** Neuer Stand der laufenden Spiele, höchstens zehn auf einmal: die eigenen immer, die übrigen reihum. */
async function pollMatches(matches: Match[] = []): Promise<Map<string, Match>> {
  const own = (m: Match) => Number([...state.followed, ...state.visited].some((s) => s === m.home || s === m.away));
  const running = matches.filter((m) => m.id.startsWith('o') && inWindow(m)).sort((a, b) => own(b) - own(a) || (latest.get(a.id)?.at ?? 0) - (latest.get(b.id)?.at ?? 0)).slice(0, 10);
  const fresh = new Map<string, Match>();
  await Promise.all(running.map(async (m) => {
    try {
      const raw = await ask(m);
      fresh.set(m.id, { ...raw, home: m.home, away: m.away });
    } catch { /* nächster Versuch in einer Minute */ }
  }));
  return keep(fresh);
}
const keep = (fresh: Map<string, Match>) => { for (const [id, match] of fresh) latest.set(id, { at: Date.now(), match }); return fresh; };
/** Bei TheSportsDB antwortet ein Abruf für den ganzen Spieltag. Stände gibt es dort fast nur im Fußball. */
async function pollRounds({ live, sport, matches }: League): Promise<Map<string, Match>> {
  const fresh = new Map<string, Match>();
  if (!live || sport !== 'football') return fresh;
  const running = new Map(matches.filter((m) => m.id.startsWith('s') && m.round && inWindow(m)).map((m) => [m.id, m]));
  await Promise.all([...new Set([...running.values()].map((m) => m.round))].slice(0, 3).map(async (r) => {
    try {
      const { events } = await (await fetch(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?${live}&r=${r}`)).json();
      for (const { id, hs, as, status, decided } of fromRound(events ?? [], Date.now())) if (running.has(id)) fresh.set(id, { ...running.get(id)!, hs, as, status, decided });
    } catch { /* gedrosselt, nächster Versuch in einer Minute */ }
  }));
  return keep(fresh);
}
async function pollCup(slug: string) {
  const fresh = await pollMatches(state.series[slug]?.cup?.matches);
  const series = state.series[slug];
  if (fresh.size && series.cup) set({ series: { ...state.series, [slug]: { ...series, cup: { ...series.cup, matches: series.cup.matches.map((m) => fresh.get(m.id) ?? m) } } } });
}

async function pollLeague(key: string) {
  const before = state.leagues[key];
  const fresh = before?.live ? await pollRounds(before) : await pollMatches(before?.matches);
  const league = state.leagues[key];
  if (fresh.size) set({ leagues: { ...state.leagues, [key]: { ...league, matches: league.matches.map((m) => fresh.get(m.id) ?? m) } } });
}

/* Laufende Spiele in den Ligen der eigenen Vereine direkt bei der Quelle nachfragen. */
const inWindow = (m: Match) => {
  const age = Date.now() - Date.parse(m.utc);
  return m.status !== 'final' && age > -60e3 && age < 5 * 3600e3;
};
async function pollLive() {
  const all = [...state.followed, ...state.visited];
  await Promise.all([...[...new Set([...all, ...all.flatMap((s) => cupsOf(state, s))])].map(pollCup), ...[...new Set(all.flatMap((s) => keysOf(state, s)))].filter((k) => k in state.leagues).map(pollLeague)]);
}

export function start() {
  refresh();
  syncPush(state.followed);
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
