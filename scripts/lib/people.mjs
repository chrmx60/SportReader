/** Nummer, Bild und englischer Name von Sportlern aus Wikidata (CC0). Der Beruf schützt vor Namensvettern. */
import { nameKey } from '../../src/lib/athletes.ts';
import { person } from './draw.mjs';
import { sparql } from './wiki.mjs';

const JOBS = {
  atp: ['Q10833314'], wta: ['Q10833314'], golf: ['Q11303721', 'Q490253'], lpga: ['Q11303721', 'Q490253'], f1: ['Q10841764', 'Q378622', 'Q10842936'], motogp: ['Q3014296', 'Q139564118'],
  radsport: ['Q2309784'], skialpin: ['Q4144610'], skispringen: ['Q13382603'], biathlon: ['Q16029547'],
};
const WOMEN = new Set(['wta', 'lpga']);
const DAY = 864e5;
const quote = (s) => `"${s.replace(/["\\]/g, '\\$&')}"`;

/** Alle Nennungen eines Berufs zählen, sonst verdeckt der bevorzugte „Geschäftsmann“ den Motorradfahrer. */
const body = (field, who) => `SELECT ?n ?p ?sex ?born (SAMPLE(?i) AS ?image) (SAMPLE(?e) AS ?en) (SAMPLE(?c) AS ?plays) (GROUP_CONCAT(DISTINCT ?d) AS ?from) WHERE {
${who}
VALUES ?job { ${JOBS[field].map((q) => `wd:${q}`).join(' ')} } ?p p:P106/ps:P106 ?job .
OPTIONAL { ?p wdt:P21 ?sex } OPTIONAL { ?p wdt:P569 ?born } OPTIONAL { ?p wdt:P18 ?i } OPTIONAL { ?p rdfs:label ?e FILTER(lang(?e) = "en") }
OPTIONAL { ?p wdt:P1532/wdt:P297 ?c } OPTIONAL { ?p wdt:P27/wdt:P297 ?d } } GROUP BY ?n ?p ?sex ?born`;
const byName = (field, names) => body(field, `VALUES ?n { ${names.flatMap((n) => ['de', 'en', 'mul'].map((l) => `${quote(n)}@${l}`)).join(' ')} } ?p rdfs:label|skos:altLabel ?n .`);
/** Bei Wikidata steht „Mirra Alexandrowna Andrejewa“, in der App ohne den Vatersnamen. Länder zuerst, sonst dauert es eine halbe Minute. */
const byLand = (field) => `SELECT DISTINCT ?n WHERE { hint:Query hint:optimizer "None" . VALUES ?l { wd:Q159 wd:Q184 wd:Q212 wd:Q232 } VALUES ?job { ${JOBS[field].map((q) => `wd:${q}`).join(' ')} } ?p wdt:P27 ?l . ?p wdt:P106 ?job . ?p rdfs:label ?n . FILTER(lang(?n) = "de") }`;
/** Nur ein eindeutiges Land wird zur Flagge. */
const land = (r) => (r.plays ?? (r.from && !r.from.includes(' ') ? r.from : undefined))?.toLowerCase();

/**
 * @param known { kürzel: { item?, image?, en?, flag?, at } }, wird ergänzt
 * @param want  [[kürzel, Athlete]], die Bekanntesten zuerst
 */
export async function lookUp(field, known, want, { now, max = 150, ask = sparql }) {
  const day = Math.floor(now / DAY);
  // Wer gefunden ist, bekommt selten ein neues Bild. Wer fehlt, wird vielleicht bald angelegt.
  const due = want.filter(([slug]) => !known[slug] || day - known[slug].at > (known[slug].item ? 60 : 30)).slice(0, max);
  if (!due.length) return 0;
  const rows = await ask(byName(field, due.map(([, a]) => a.name)));
  const missing = new Set(due.map(([, a]) => a.name).filter((n) => !rows.some((r) => r.n === n)));
  if (missing.size && ['atp', 'wta', 'biathlon'].includes(field)) {
    const full = (await ask(byLand(field))).map((r) => r.n).filter((n) => n !== person(n) && missing.has(person(n)));
    if (full.length) rows.push(...(await ask(byName(field, full))).map((r) => ({ ...r, n: person(r.n) })));
  }
  const year = new Date(now).getUTCFullYear();
  for (const [slug, a] of due) {
    const woman = WOMEN.has(field) || a.group === 'Frauen', man = ['atp', 'golf'].includes(field) || a.group === 'Männer';
    const hits = new Map();
    for (const r of rows) {
      if (r.n !== a.name || (woman && r.sex === 'Q6581097') || (man && r.sex === 'Q6581072')) continue;
      const age = year - Number(r.born?.slice(0, 4));
      if (age < 14 || age > 65) continue;
      hits.set(r.p, r);
    }
    // Zwei Personen mit Namen und Beruf: lieber kein Bild als das falsche.
    const r = hits.size === 1 ? [...hits.values()][0] : null;
    const old = known[slug];
    known[slug] = r ? { item: r.p, image: r.image ? decodeURIComponent(r.image.split('/').pop()) : undefined, en: r.en && nameKey(r.en) !== nameKey(a.name) ? r.en : undefined, flag: land(r), at: day } : { ...(old?.item ? old : {}), at: day };
  }
  return due.length;
}
