/**
 * Prüft die Prognose an abgeschlossenen Saisons: Nach einem Viertel, der Hälfte und drei Vierteln der Spiele
 * wird geschätzt und mit der Abschlusstabelle verglichen. Aufruf: npm run backtest [-- bl1 2023 2024]
 */
import { readFile } from 'node:fs/promises';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { counts, standings } from '../src/lib/table.ts';
import { review, simulate, startValues } from './lib/forecast.mjs';
import { fromSportsDb } from './lib/sportsdb.mjs';
import { get, sleep } from './lib/http.mjs';
import { resolve } from '../config/teams.mjs';

const leagues = JSON.parse(await readFile('config/leagues.json', 'utf8'));
const [key, ...years] = process.argv.slice(2);
const now = new Date();
const last = now.getUTCFullYear() - (now.getUTCMonth() >= 6 ? 1 : 2);
const seasons = years.length ? years.map(Number) : [last - 1, last];

async function load(cfg, year) {
  if (cfg.provider === 'openligadb') return (await get(`https://api.openligadb.de/getmatchdata/${cfg.id}/${year}`)).map((m) => fromOpenLiga(m));
  const out = [];
  for (let r = 1; r <= cfg.rounds; r++) {
    const { events } = await get(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${cfg.id}&r=${r}&s=${year}-${year + 1}`);
    out.push(...(events ?? []).map((e) => fromSportsDb(e)));
    await sleep(3000);
  }
  return out;
}

/** Saison mit unseren Vereinskürzeln, nur gespielte Spiele. Ohne die Schussdaten der DEL, im Betrieb kommen sie dazu. */
async function past(cfg, season) {
  const matches = (await load(cfg, season)).filter((m) => m.home.name && m.away.name && counts(m))
    .map((m) => ({ ...m, home: resolve(m.home.name).slug, away: resolve(m.away.name).slug })).sort((a, b) => a.utc.localeCompare(b.utc));
  const teams = [...new Set(matches.flatMap((m) => [m.home, m.away]))].map((slug) => ({ slug, name: slug }));
  return { ...cfg, season, teams, adjustments: {}, matches, playoffs: false };
}
const before = {}; // Stärken der Vorsaison je Jahr, auch aus den Nachbarligen mit derselben Quelle
async function strengthsOf(cfg, season) {
  const all = (before[season] ??= {});
  for (const l of leagues) {
    if (l.key !== cfg.key && !(cfg.ladder && l.ladder === cfg.ladder && l.provider === 'openligadb')) continue;
    if (l.key in all) continue;
    const old = await past(l, season);
    all[l.key] = old.matches.length > 100 ? review(old) : undefined;
  }
  return all;
}

const results = [];
for (const cfg of leagues.filter((l) => (key ? l.key === key : l.provider === 'openligadb'))) {
  for (const season of seasons) {
    const league = await past(cfg, season);
    const { matches, teams } = league;
    const played = teams.map((t) => matches.filter((m) => m.home === t.slug || m.away === t.slug).length);
    if (!teams.length || Math.max(...played) - Math.min(...played) > 2) { console.warn(`${cfg.key} ${season}: unvollständig, übersprungen`); continue; }
    const start = startValues(league, await strengthsOf(cfg, season - 1), leagues);
    const end = standings(league).map((r) => r.slug);
    const first = cfg.split ? matches.filter((m) => m.round <= cfg.split.after) : matches;
    for (const part of [0.25, 0.5, 0.75]) {
      const cut = Math.round(first.length * part);
      const open = { ...league, matches: first.map((m, i) => (i < cut ? m : { ...m, status: 'scheduled', hs: null, as: null })) };
      const table = standings({ ...open, split: undefined }).map((r) => r.slug);
      for (const f of simulate(open, { runs: 3000, start })) for (const g of cfg.goals) {
        const from = (g.from ?? 1) - 1;
        const to = g.title ? 1 : g.to;
        const hit = (list) => { const i = list.indexOf(f.slug); return i >= from && i < to ? 1 : 0; };
        results.push({ key: cfg.key, p: f.ranks.slice(from, to).reduce((a, b) => a + b, 0), y: hit(end), naive: hit(table) });
      }
    }
  }
}
const mean = (list, f) => list.reduce((s, x) => s + f(x), 0) / list.length;
console.log('Mittlerer quadratischer Fehler, kleiner ist besser');
for (const k of new Set(results.map((r) => r.key))) {
  const r = results.filter((x) => x.key === k);
  console.log(`  ${k.padEnd(13)} Prognose ${mean(r, (x) => (x.p - x.y) ** 2).toFixed(4)}   Tabelle bleibt so ${mean(r, (x) => (x.naive - x.y) ** 2).toFixed(4)}`);
}
console.log('Geschätzt und eingetreten');
const edges = [0, 0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95, 1.01];
for (let i = 1; i < edges.length; i++) {
  const r = results.filter((x) => x.p >= edges[i - 1] && x.p < edges[i]);
  if (r.length) console.log(`  ${(mean(r, (x) => x.p) * 100).toFixed(1).padStart(5)} %  ${(mean(r, (x) => x.y) * 100).toFixed(1).padStart(5)} %  (${r.length})`);
}
