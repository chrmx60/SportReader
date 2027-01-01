import { useEffect, useState } from 'preact/hooks';
import { readBio, readSeasons, type Stint } from './bio';
import { careerQuery, merge, profileQuery, readProfiles, type Profile, type Row } from './wikidata';

/* Nachschlagen: Spieler der App aus dem Datenlauf, alles andere direkt aus Wikipedia und Wikidata. */

const BASE: string = import.meta.env.VITE_DATA_URL || './data';
export interface Player { id: string; name: string; team: string; pos?: 'G' | 'D' | 'M' | 'F'; no?: string; born?: string; nation?: string; since?: string; from?: string; place?: string }
export interface Players { clubs: Record<string, { item: string; article: string; second?: boolean }>; players: Player[] }
interface Profiles { profiles: Record<string, Profile> }

const cache = new Map<string, Promise<any>>();
/** Jede Anfrage nur einmal je Sitzung. Fehlschläge werden nicht gemerkt. */
function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, run().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key)!;
}
async function json(url: string, init?: RequestInit) {
  const load = () => fetch(url, { signal: AbortSignal.timeout(20000), ...init });
  // Ist Wikipedia überlastet, sieht der Browser je nach Server nur einen Netzfehler. Ein zweiter Versuch genügt meist.
  let res = await load().catch(() => null);
  if (!res || res.status === 429 || res.status === 503) {
    await new Promise((r) => setTimeout(r, 2500));
    res = await load();
  }
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}
const file = <T,>(name: string) => once<T>(name, () => json(`${BASE}/lookup/${name}?t=${Math.floor(Date.now() / 36e5)}`));
export const players = () => file<Players>('players.json');
const profiles = () => file<Profiles>('profiles.json');
export const isItem = (id: string) => /^Q\d+$/.test(id);

/** Ein Artikel lässt sich wie eine Nummer öffnen. Der Abschnitt hinter # fällt weg. */
export const factsUrl = (title: string) => `#/fakten/${encodeURIComponent(title.split('#')[0])}`;

/** Die Statistik verlinkt mit eigenen IDs, die hier übersetzt werden. */
export const resolveId = async (id: string) => (isItem(id) ? id : (await file<Record<string, string>>('ids.json').catch(() => ({} as Record<string, string>)))[id] ?? id);

/** Umgekehrt: unter welchen IDs der Spieler in der Statistik steht. */
export const statIds = async (item: string) => Object.entries(await file<Record<string, string>>('ids.json').catch(() => ({} as Record<string, string>))).flatMap(([id, x]) => (x === item ? [id] : []));

const plain = (n: string) => n.normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase().trim();
/** Torschützen heißen in den Ergebnisdaten mal „Haugen“, mal „Kevin Volland“. Nur eindeutige Treffer zählen. */
export function sameName(name: string, all: Player[]): Player | undefined {
  const n = plain(name);
  const hits = all.filter((p) => plain(p.name) === n);
  if (hits.length) return hits[0];
  const last = n.split(' ').at(-1)!;
  const near = all.filter((p) => plain(p.name).split(' ').at(-1) === last);
  return near.length === 1 && (!n.includes(' ') || plain(near[0].name)[0] === n[0]) ? near[0] : undefined;
}

const api = (host: string, params: Record<string, string>) =>
  json(`https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`);
const sparql = async (query: string): Promise<Row[]> => {
  const r = await json(`https://query.wikidata.org/sparql?${new URLSearchParams({ query })}`, { headers: { Accept: 'application/sparql-results+json' } });
  return r.results.bindings.map((b: any) => Object.fromEntries(Object.entries<any>(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])));
};

export const person = (id: string) => once<Profile | null>(`p:${id}`, async () => {
  const known = (await profiles().catch(() => null))?.profiles[id];
  if (known || !isItem(id)) return known ?? null;
  const [facts, career] = await Promise.all([sparql(profileQuery([id])), sparql(careerQuery([id]))]);
  const found = readProfiles(facts, career)[id];
  const doc = found?.article ? await article(found.article).catch(() => null) : null;
  return found ? merge(found, doc && readBio(doc.wiki)) : null;
});
export const seasonsOf = (a: Article) => readSeasons(a.wiki);

/** Spieler anderer Vereine der App, die zur gleichen Zeit im selben Verein waren. */
export interface Mate { player: Player; club: string; from: number; to: number }
export async function mates(id: string): Promise<Mate[]> {
  const [all, data] = await Promise.all([players(), profiles()]);
  const me = all.players.find((p) => p.id === id);
  const own = data.profiles[id]?.career ?? [];
  const now = new Date().getFullYear();
  const key = (x: Stint) => x.c.toLowerCase();
  const mine = new Map<string, Stint[]>();
  for (const x of own) if (x.f) mine.set(key(x), [...(mine.get(key(x)) ?? []), x]);
  const out: Mate[] = [];
  for (const p of all.players) {
    if (p.id === id || p.team === me?.team) continue;
    let best: Mate | null = null;
    for (const x of data.profiles[p.id]?.career ?? []) {
      for (const y of mine.get(key(x)) ?? []) {
        if (!x.f) continue;
        const from = Math.max(x.f, y.f!);
        const to = Math.min(x.t ?? now, y.t ?? now);
        // Nur ein gemeinsames Jahr heißt oft: einer ging, als der andere kam.
        if (to > from && (!best || to - from > best.to - best.from)) best = { player: p, club: x.c, from, to };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.to - a.to || (b.to - b.from) - (a.to - a.from));
}

export interface Article { title: string; text: string; wiki: string; item?: string }
/** Artikel als Text und Quelltext. `exact` ist der Titel in der deutschsprachigen Wikipedia. */
export const article = (title: string) => once<Article | null>(`a:${title}`, async () => {
  const r = await api('de.wikipedia.org', { action: 'query', titles: title, redirects: '1', prop: 'extracts|revisions|pageprops', explaintext: '1', ppprop: 'wikibase_item', rvprop: 'content', rvslots: 'main' });
  const p = r.query?.pages?.[0];
  return !p || p.missing ? null : { title: p.title, text: p.extract ?? '', wiki: p.revisions?.[0].slots.main.content ?? '', item: p.pageprops?.wikibase_item };
});

/** Name und Artikel zu einer Wikidata-Nummer, dazu ob es eine Person ist. */
export const entity = (id: string) => once<{ name: string; article?: string; person: boolean } | null>(`e:${id}`, async () => {
  const rows = await sparql(`SELECT ?k ?v WHERE { { wd:${id} rdfs:label ?v FILTER(lang(?v) IN ("de", "en", "mul")) BIND(lang(?v) AS ?k) } UNION { ?a schema:about wd:${id}; schema:isPartOf <https://de.wikipedia.org/>; schema:name ?v BIND("article" AS ?k) } UNION { wd:${id} wdt:P31 wd:Q5 BIND("person" AS ?k) BIND("1" AS ?v) } }`);
  const get = (k: string) => rows.find((r) => r.k === k)?.v;
  const name = get('de') ?? get('article') ?? get('mul') ?? get('en');
  return name ? { name, article: get('article'), person: !!get('person') } : null;
});

/** Vereine einer Liga. Wikidata hinkt manchmal eine Saison hinterher, deshalb nur als Einstieg. */
export const clubsOf = (id: string) => once(`c:${id}`, async () => {
  const rows = await sparql(`SELECT DISTINCT ?c ?n WHERE { ?c p:P118 ?s . ?s ps:P118 wd:${id} ; a wikibase:BestRank . FILTER NOT EXISTS { ?s pq:P582 [] } FILTER NOT EXISTS { ?c wdt:P31 wd:Q5 } FILTER NOT EXISTS { ?c wdt:P31 wd:Q27020041 } FILTER NOT EXISTS { ?c wdt:P576 [] } ?c rdfs:label ?n FILTER(lang(?n) = "de") } ORDER BY ?n LIMIT 80`);
  return rows.length < 8 || rows.length > 60 ? [] : rows; // sonst ist die Liste offensichtlich unvollständig
});

const SPORTS = ['Q2736', 'Q41466', 'Q5372', 'Q8418', 'Q41323', 'Q1734'];
export interface Hit { id: string; name: string; what: string }
/** Vereine, Ligen und Sportler weltweit. Einzelne Saisons und Spiele fallen heraus. */
export async function searchWorld(text: string): Promise<Hit[]> {
  const words = text.replace(/[":|()\\/~*?!-]/g, ' ').trim();
  if (!words) return [];
  return once(`s:${words}`, async () => {
    const r = await api('www.wikidata.org', {
      action: 'query', generator: 'search', gsrnamespace: '0', gsrlimit: '20', gsrsearch: `${words} ${SPORTS.map((s) => `haswbstatement:P641=${s}`).join('|').replace(/\|haswbstatement:/g, '|')} -haswbstatement:P31=Q27020041`,
      prop: 'entityterms', wbetlanguage: 'de', wbetterms: 'label|description', uselang: 'de',
    });
    if (r.error) throw new Error(r.error.code);
    return (r.query?.pages ?? []).sort((a: any, b: any) => a.index - b.index)
      .map((p: any) => ({ id: p.title, name: p.entityterms?.label?.[0] ?? '', what: p.entityterms?.description?.[0] ?? '' }))
      .filter((h: Hit) => h.name && !/\b\d{4}([/–-]\d{2,4})?\b/.test(h.name.replace(/^\d{4}|\b(1860|1846|1899)\b/g, '')) && !/^(saison|spielzeit|finale|trainingsgelände|fernsehsender|fernsehkanal|stadion)|\b(saison|spiel zwischen|wikimedia|familienname)\b/i.test(h.what))
      .slice(0, 8);
  });
}

/** Lädt beim Öffnen und bei neuem Schlüssel. undefined = lädt, null = nichts da oder fehlgeschlagen. */
export function useLoad<T>(key: string | null | undefined, run: () => Promise<T>): { data?: T | null; failed: boolean } {
  const [state, set] = useState<{ key?: string | null; data?: T | null; failed: boolean }>({ failed: false });
  useEffect(() => {
    let current = true;
    if (key) run().then((data) => current && set({ key, data, failed: false }), () => current && set({ key, data: null, failed: true }));
    return () => { current = false; };
  }, [key]);
  return state.key === key ? state : { failed: false };
}
