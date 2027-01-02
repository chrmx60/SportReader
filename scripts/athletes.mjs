/**
 * Seiten der Einzelsportler, läuft nach series.mjs:
 *   athletes/<kürzel>.json Ergebnisse je Person
 *   athletes/index.json    Namen für die Suche
 *   athletes/people.json   was Wikidata zu ihnen weiß, bleibt zwischen den Läufen liegen
 *   sources/<kürzel>.json  News-Suche je Person, gesucht wird erst beim Öffnen der Seite
 */
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { FIELDS } from '../src/lib/athletes.ts';
import { athleteNews } from './lib/athlete-news.mjs';
import { collect, weight } from './lib/athletes.mjs';
import { lookUp } from './lib/people.mjs';
import { save } from './lib/save.mjs';
import { sourceList } from './lib/sources.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const now = Date.now();
const text = (f) => readFile(`${OUT}/${f}`, 'utf8').catch(() => null);
const read = async (f) => JSON.parse(await text(f));
const write = async (f, data) => { const next = JSON.stringify(data); if (next !== await text(f)) await save(`${OUT}/${f}`, next); };
await mkdir(`${OUT}/athletes`, { recursive: true });
await mkdir(`${OUT}/sources`, { recursive: true });

const people = (await read('athletes/people.json')) ?? {};
const index = [];
/** Abfragen bei Wikidata je Lauf. Beim ersten Mal dauert es deshalb ein paar Läufe, bis alle Bilder da sind. */
let turns = Number(process.env.PEOPLE_TURNS ?? 4);
for (const [field, { sport, news = sport, series }] of Object.entries(FIELDS)) {
  const list = [];
  for (const key of series) {
    const data = await read(`sport/${key}.json`);
    if (!data) continue;
    const files = new Map();
    for (const f of await readdir(`${OUT}/sport/${key}`).catch(() => [])) if (f.endsWith('.json') && f !== '_state.json') files.set(f.slice(0, -5), await read(`sport/${key}/${f}`));
    list.push({ key, ...data, files });
  }
  if (!list.length) continue;
  const athletes = collect(field, list);
  const ranked = Object.entries(athletes).map(([slug, a]) => [slug, a, weight(slug, a, list)]).sort((a, b) => a[2] - b[2] || b[1].results.length - a[1].results.length);
  const known = (people[field] ??= {});
  while (turns > 0 && await lookUp(field, known, ranked, { now }).catch((e) => console.warn(`Wikidata, ${field}: ${e.message}`))) turns--;
  await write('athletes/people.json', people);
  for (const [slug, a, w] of ranked) {
    const k = known[slug];
    if (k?.item) Object.assign(a, { item: k.item, image: k.image, flag: a.flag ?? k.flag });
    index.push([w, [slug, a.name, field === 'f1' || field === 'motogp' ? `${sport}${a.sub ? `, ${a.sub}` : ''}` : sport, a.image ?? 0, a.flag ?? 0, a.item ?? 0]]);
    await write(`athletes/${slug}.json`, a);
    await write(`sources/${slug}.json`, sourceList(athleteNews({ name: a.name, en: k?.en, sport: news })));
  }
  console.log(`${field}: ${ranked.length} Sportler`);
}
await write('athletes/index.json', index.sort((a, b) => a[0] - b[0]).map(([, row]) => row));
