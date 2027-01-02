/**
 * Wikipedia und Wikidata abfragen. Ohne Anmeldung sind 10 Anfragen pro Minute erlaubt,
 * deshalb nacheinander, in Bündeln zu 50 und mit Wartezeit nach Vorgabe des Servers.
 */
import { sleep } from './http.mjs';

const headers = { 'User-Agent': 'SportsLookup/1.0', 'Accept-Encoding': 'gzip' };

async function request(url, init = {}) {
  let last;
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { ...init, headers: { ...headers, ...init.headers }, signal: AbortSignal.timeout(65000) }).catch((e) => e);
    if (res.ok) return res.json();
    last = new Error(`${res.status ?? res.message} ${url.slice(0, 80)}`);
    if (res.status && res.status !== 429 && res.status < 500) break;
    const wait = Math.max(Number(res.headers?.get('retry-after')) || 0, 5 * 2 ** i);
    console.warn(`${new URL(url).host}: ${res.status ?? res.message}, warte ${wait} s`);
    await sleep(1000 * wait);
  }
  throw last;
}

/** Wikitext und Wikidata-Nummer zu Seitentiteln. Ergebnis: angefragter Titel → { title, item, text }. `other`: dazu der Titel in dieser Sprache. */
export async function pages(titles, { text = true, lang = 'de', other } = {}) {
  const out = new Map();
  for (let i = 0; i < titles.length; i += 50) {
    const part = titles.slice(i, i + 50);
    let next = {};
    do {
      const body = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', redirects: '1', titles: part.join('|'),
        prop: ['pageprops', text && 'revisions', other && 'langlinks'].filter(Boolean).join('|'), ppprop: 'wikibase_item', ...(text && { rvprop: 'content', rvslots: 'main' }), ...(other && { lllang: other, lllimit: '500' }), ...next,
      });
      const r = await request(`https://${lang}.wikipedia.org/w/api.php`, { method: 'POST', body });
      const via = new Map([...(r.query?.normalized ?? []), ...(r.query?.redirects ?? [])].map((x) => [x.from, x.to]));
      const byTitle = new Map((r.query?.pages ?? []).map((p) => [p.title, p]));
      for (const t of part) {
        let to = t;
        for (let n = 0; n < 4 && via.has(to); n++) to = via.get(to);
        const p = byTitle.get(to);
        if (!p || p.missing) continue;
        const old = out.get(t);
        out.set(t, { title: p.title, item: p.pageprops?.wikibase_item ?? old?.item, text: p.revisions?.[0].slots.main.content ?? old?.text, other: p.langlinks?.[0]?.title ?? old?.other });
      }
      next = r.continue;
      await sleep(7000);
    } while (next);
  }
  return out;
}

/** SPARQL-Abfrage an Wikidata, Zeilen als einfache Objekte. */
export async function sparql(query) {
  const r = await request('https://query.wikidata.org/sparql', {
    method: 'POST', body: new URLSearchParams({ query }), headers: { Accept: 'application/sparql-results+json' },
  });
  await sleep(1000);
  return r.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])));
}

/** Dateinamen auf Wikimedia Commons. Über Wikidata, weil dort ein eigenes, großzügigeres Limit gilt. */
export async function files(search) {
  const rows = await sparql(`SELECT DISTINCT ?t WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "commons.wikimedia.org"; wikibase:api "Generator"; mwapi:generator "search"; mwapi:gsrsearch ${JSON.stringify(search)}; mwapi:gsrnamespace "6"; mwapi:gsrlimit "max". ?t wikibase:apiOutput mwapi:title. } } ORDER BY ?t`);
  return rows.map((r) => r.t);
}
