/* Wikidata-Abfragen, die der Datenlauf und die App gemeinsam nutzen. */

import type { Bio, SeasonTable, Stint } from './bio.ts';

export type Row = Record<string, string>;
/** Steckbrief eines Spielers. Der Wikipedia-Artikel geht vor, Wikidata füllt die Lücken. */
export interface Profile extends Bio {
  name?: string;
  born?: string;
  nations?: string[];
  article?: string;
  ids?: Partial<Record<'tm' | 'ep' | 'nhl', string>>;
  /** Vertragsende */
  until?: number;
  /** Einsätze für den heutigen Verein je Saison und Wettbewerb */
  club?: { name: string; table: SeasonTable };
  /** Artikel der englischen Wikipedia, aus dem Vertrag und Einsätze stammen */
  source?: string;
}

const list = (ids: string[]) => ids.filter((q) => /^Q\d+$/.test(q)).map((q) => `wd:${q}`).join(' ');

export const profileQuery = (ids: string[]) => `SELECT ?p ?k ?v ?l WHERE { VALUES ?p { ${list(ids)} }
{ ?p rdfs:label ?v FILTER(lang(?v) = "de") BIND("name" AS ?k) }
UNION { ?p wdt:P569 ?v BIND("born" AS ?k) }
UNION { ?p wdt:P19 ?o . ?o rdfs:label ?v FILTER(lang(?v) = "de") BIND("place" AS ?k) }
UNION { ?p wdt:P1532|wdt:P27 ?o . ?o rdfs:label ?v FILTER(lang(?v) = "de") BIND("nation" AS ?k) }
UNION { ?p p:P2048/psn:P2048/wikibase:quantityAmount ?v BIND("height" AS ?k) }
UNION { ?p wdt:P8006|wdt:P423 ?o . ?o rdfs:label ?v FILTER(lang(?v) = "de") BIND("foot" AS ?k) }
UNION { ?p wdt:P18 ?v BIND("image" AS ?k) }
UNION { ?p wdt:P2446 ?v BIND("tm" AS ?k) } UNION { ?p wdt:P2481 ?v BIND("ep" AS ?k) } UNION { ?p wdt:P3522 ?v BIND("nhl" AS ?k) }
UNION { ?a schema:about ?p; schema:isPartOf <https://de.wikipedia.org/>; schema:name ?v BIND("article" AS ?k) } }`;

export const careerQuery = (ids: string[]) => `SELECT ?p ?s ?c ?n ?from ?to ?games ?goals WHERE { VALUES ?p { ${list(ids)} }
?p p:P54 ?s . ?s ps:P54 ?c ; wikibase:rank ?r FILTER(?r != wikibase:DeprecatedRank)
OPTIONAL { ?c rdfs:label ?de FILTER(lang(?de) = "de") } OPTIONAL { ?c rdfs:label ?en FILTER(lang(?en) = "en") } BIND(COALESCE(?de, ?en) AS ?n)
OPTIONAL { ?s pq:P580 ?from } OPTIONAL { ?s pq:P582 ?to } OPTIONAL { ?s pq:P1350 ?games } OPTIONAL { ?s pq:P1351 ?goals } }`;

const year = (s?: string) => (s && /^\d{4}/.test(s) ? Number(s.slice(0, 4)) : undefined);
const count = (s?: string) => (s && /^\d/.test(s) ? Math.round(Number(s)) : undefined);
const isNational = (club: string) => /national(mannschaft|team)|olympiamannschaft|olympiaauswahl/i.test(club);

/** Zeilen beider Abfragen zu Profilen. */
export function readProfiles(facts: Row[], career: Row[]): Record<string, Profile> {
  const out: Record<string, Profile> = {};
  const of = (q: string) => (out[q] ??= {});
  for (const { p, k, v } of facts) {
    const x = of(p);
    if (k === 'nation') { if (!x.nations?.includes(v)) (x.nations ??= []).push(v); }
    else if (k === 'born') { if (!x.born && /^\d{4}-\d\d-\d\d/.test(v)) x.born = v.slice(0, 10); }
    else if (k === 'height') { const cm = Math.round(Number(v) * 100); if (cm > 140 && cm < 230) x.height = cm; }
    else if (k === 'foot') { x.foot = /beid/i.test(v) ? 'beidseitig' : /link/i.test(v) ? 'links' : /recht/i.test(v) ? 'rechts' : x.foot; }
    else if (k === 'image') x.image ??= decodeURIComponent(v.split('/').pop()!);
    else if (k === 'tm' || k === 'ep' || k === 'nhl') (x.ids ??= {})[k] = v;
    else if (k === 'name' || k === 'place' || k === 'article') x[k] ??= v;
  }
  const seen = new Set<string>();
  for (const r of career) {
    if (!r.n || seen.has(r.s)) continue; // mehrere Werte je Angabe ergeben doppelte Zeilen
    seen.add(r.s);
    const stint: Stint = Object.fromEntries(Object.entries({ c: r.n, f: year(r.from), t: year(r.to), g: count(r.games), s: count(r.goals) }).filter(([, v]) => v !== undefined)) as any;
    (of(r.p)[isNational(r.n) ? 'national' : 'career'] ??= []).push(stint);
  }
  const at = (x: Stint) => x.f ?? x.t ?? 0;
  for (const x of Object.values(out)) { x.career?.sort((a, b) => at(b) - at(a)); x.national?.sort((a, b) => at(b) - at(a)); }
  return out;
}

export function merge(known: Profile | undefined, bio: Bio | null): Profile {
  const out: Profile = { ...known, ...bio };
  // Beides stammt dann aus dem Artikel, sonst stünde eine Station doppelt da.
  if (!bio?.career) out.career = known?.career;
  return out;
}
