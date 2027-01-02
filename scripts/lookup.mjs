/**
 * Kader und Karrieren für das Nachschlagen. Läuft alle drei Tage.
 *   lookup/players.json   alle Spieler der App, klein genug für die Suche
 *   lookup/profiles-<n>.json  Steckbrief, Stationen und frühere Mitspieler, Schlüssel ist die Wikidata-Nummer
 *   lookup/ids.json       ID aus der Statistik → Spieler-ID
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { readBio } from '../src/lib/bio.ts';
import { findMates, shelf, SHELVES } from '../src/lib/mates.ts';
import { careerQuery, merge, profileQuery, readProfiles } from '../src/lib/wikidata.ts';
import { articles, seasons, second, templates } from '../config/lookup.mjs';
import { slugify } from '../config/teams.mjs';
import { basketballRoster, hockeyTemplate, nameTemplate, squadTable, lastSquad } from './lib/squads.mjs';
import { fillClub } from './lib/clubseason.mjs';
import { pages, sparql } from './lib/wiki.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const write = (f, d) => writeFile(`${OUT}/lookup/${f}`, JSON.stringify(d));
const chunks = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
// Akzente vorher trennen, damit aus „ğ“ ein g wird
const slug = (s) => slugify(s.replace(/[äöüß]/gi, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c.toLowerCase()]).normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
const quote = (s) => JSON.stringify(s);
await mkdir(`${OUT}/lookup`, { recursive: true });

const today = new Date();
const season = today.getUTCFullYear() - (today.getUTCMonth() >= 6 ? 0 : 1);
const { leagues } = await read('index.json');
const old = await read('lookup/players.json');
// Vereine im Europapokal stehen auch in ihrer Liga, die Liga geht vor.
const home = new Map([...leagues].sort((a, b) => Number(!!b.cup) - Number(!!a.cup)).flatMap((l) => l.teams.map((t) => [t.slug, l.key])));
const teams = leagues.flatMap((l) => l.teams.filter((t) => home.get(t.slug) === l.key).map((t) => ({ ...t, sport: l.sport, league: l.key, title: second[t.slug] ?? articles[t.slug] ?? t.name })))
  // Wer in beiden Kadern steht, gehört zur ersten Mannschaft.
  .sort((a, b) => Number(/ II$/.test(a.name)) - Number(/ II$/.test(b.name)));

// 1. Kader
const docs = await pages([...new Set(teams.map((t) => t.title))]);
const fallback = teams.filter((t) => docs.get(t.title) && !second[t.slug]);
const tpl = await pages([...new Set(fallback.flatMap((t) => templates(docs.get(t.title).title, docs.get(t.title).text)))]);
const squads = [];
const clubs = {};
for (const t of teams) {
  const doc = docs.get(t.title);
  // Die Vorlage im Vereinsartikel nennt die erste Mannschaft.
  const nav = doc && !second[t.slug] && templates(doc.title, doc.text).map((x) => tpl.get(x)?.text).find(Boolean);
  let squad = [];
  if (t.sport === 'hockey') squad = nav ? hockeyTemplate(nav) : [];
  else if (t.sport === 'basketball') squad = doc ? basketballRoster(doc.text, season) : [];
  else if (doc) { squad = squadTable(doc.text, { second: !!second[t.slug] }); if (!squad.length && nav) squad = nameTemplate(nav); }
  // Die Spalten kennen nur Positionen aus dem Fußball, im Handball kämen alle als Torwart heraus.
  if (t.sport === 'handball') squad = squad.map(({ pos, ...p }) => p);
  if (doc?.item) clubs[t.slug] = { item: doc.item, article: doc.title, ...(second[t.slug] && { second: true }) };
  // Lässt sich ein Artikel nicht mehr lesen, bleibt der letzte Kader stehen.
  if (!squad.length) squad = lastSquad(old?.players, t.slug, squads);
  if (!squad.length) console.warn(`${t.slug}: kein Kader (${doc ? doc.title : 'Artikel fehlt'})`);
  squads.push(...squad.map((p) => ({ ...p, team: t.slug })));
}
console.log(`${squads.length} Spieler aus ${new Set(squads.map((p) => p.team)).size} Kadern`);

// Die Statistik kennt Wechsel während der Saison, die in der Kadervorlage oft fehlen. Sie geht bei Verein und Nummer vor.
const plain = (s) => slug(s).replace(/-/g, '');
for (const l of leagues) {
  const stats = await read(`players/${l.key}.json`);
  if (!stats) continue;
  const pool = squads.filter((p) => l.teams.some((t) => t.slug === p.team));
  let fresh = 0;
  for (const x of stats.players) {
    const last = plain(x.last ?? x.name.split(' ').pop());
    const near = (p) => !x.born || !p.born || Math.abs(x.born.slice(0, 4) - p.born.slice(0, 4)) <= 1;
    const hit = pool.find((p) => !p.stat && plain(p.name) === plain(x.name) && near(p))
      ?? (x.born && pool.find((p) => !p.stat && p.born === x.born && (plain(p.name).includes(last) || last.includes(plain(p.name.split(' ').pop())))));
    const now = { stat: x.id, team: x.team, ...(x.no != null && { no: String(x.no) }) };
    if (hit) Object.assign(hit, now);
    else {
      fresh++;
      squads.push({ name: x.name, article: x.name, pos: x.pos, ...(x.born && { born: x.born }), ...(x.nation && { nation: x.nation }), ...(x.birthplace && { place: x.birthplace }), ...now });
    }
  }
  console.log(`${l.key}: ${stats.players.length} Spieler in der Statistik, ${fresh} fehlten im Kader`);
}

// 2. Artikel lesen. Wer keinen hat, wird über Name und Geburtsdatum in Wikidata gesucht.
const found = await pages([...new Set(squads.filter((p) => p.article && !p.id).map((p) => p.article))]);
const byArticle = new Map();
const bios = new Map();
const born = (text) => Number(/geburts(?:tag|datum)\s*=.*?((?:19|20)\d{2})/i.exec(text)?.[1]);
for (const p of squads) {
  const doc = found.get(p.article);
  // Ohne Spieler-Infobox oder mit anderem Geburtsjahr führt der Link zu einem Namensvetter.
  if (!doc?.item || !/\{\{Infobox (Fußball|Eishockey)/i.test(doc.text) || (p.born && Math.abs(born(doc.text) - Number(p.born.slice(0, 4))) > 1)) continue;
  byArticle.set(p.article, doc.item);
  bios.set(doc.item, { ...readBio(doc.text), article: doc.title });
}
console.log(`${byArticle.size} Spielerartikel gelesen`);
const byBirth = new Map();
for (const part of chunks(squads.filter((p) => p.born && !p.id && !byArticle.has(p.article)), 120)) {
  const values = part.flatMap((p) => ['de', 'en', 'mul'].map((l) => `(${quote(p.name)}@${l} "${p.born}T00:00:00Z"^^xsd:dateTime)`)).join(' ');
  for (const r of await sparql(`SELECT DISTINCT ?l ?p WHERE { hint:Query hint:optimizer "None". VALUES (?l ?b) { ${values} } ?p rdfs:label ?l . ?p wdt:P569 ?b }`)) byBirth.set(r.l, r.p);
}

const players = new Map();
const ids = {};
for (const { article, stat, ...p } of squads) {
  const id = p.id ?? byArticle.get(article) ?? byBirth.get(p.name) ?? `${p.team}-${slug(p.name)}`;
  if (!players.has(id) || stat) players.set(id, { ...p, id });
  if (stat) ids[stat] = id;
}

// 3. Steckbriefe und Stationen
const profiles = {};
for (const part of chunks([...players.keys()].filter((id) => /^Q\d+$/.test(id)), 120)) {
  const [facts, career] = [await sparql(profileQuery(part)), await sparql(careerQuery(part))];
  const known = readProfiles(facts, career);
  for (const id of part) if (known[id] || bios.has(id)) profiles[id] = merge(known[id], bios.get(id) ?? null);
}
for (const [id, p] of players) {
  const x = profiles[id];
  if (x && !p.born && x.born) p.born = x.born;
}

// Ein halb gelungener Lauf darf den guten Stand nicht ersetzen.
if (players.size < 0.7 * (old?.players.length ?? 1000)) throw new Error(`nur ${players.size} Spieler gelesen`);

const stamp = new Date().toISOString();
await write('players.json', { updatedAt: stamp, clubs, players: [...players.values()] });
const mates = findMates([...players.values()], (id) => profiles[id]?.career);

// 4. Viele Spieler der Regionalliga haben keinen Artikel. Stationen, Vertrag und Einsätze kommen dann aus den Saisonartikeln.
for (const slug of Object.keys(seasons)) {
  const club = { name: teams.find((t) => t.slug === slug).name, article: clubs[slug]?.article, ...seasons[slug] };
  console.log(`${slug}: ${await fillClub(club, season, [...players.values()].filter((p) => p.team === slug), profiles)}`);
}
for (let n = 0; n < SHELVES; n++) {
  const part = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => shelf(id) === n));
  await write(`profiles-${n}.json`, { updatedAt: stamp, profiles: part(profiles), mates: part(mates) });
}
await rm(`${OUT}/lookup/profiles.json`, { force: true });
await write('ids.json', ids);
console.log(`${players.size} Spieler, ${Object.keys(profiles).length} mit Steckbrief, ${Object.values(profiles).filter((p) => p.career?.length).length} mit Stationen`);
