/**
 * Holt Spiele und Nachrichten und schreibt sie als JSON nach public/data.
 * Fällt eine Quelle aus, bleibt der letzte Stand stehen.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { correct, corrections, fromSportsDb, roundsToFetch } from './lib/sportsdb.mjs';
import { markTentative } from './lib/tentative.mjs';
import { get, sleep } from './lib/http.mjs';
import { fromBing, merge, parseRss, parseYouTube, relevant } from './lib/news.mjs';
import { forecast, review, startValues } from './lib/forecast.mjs';
import { calendar } from './lib/calendar.mjs';
import { linksOf, nickOf, newsConfig, priority, resolve } from '../config/teams.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const now = new Date();
const stamp = now.toISOString();
const season = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const write = (f, d) => writeFile(`${OUT}/${f}`, JSON.stringify(d));
for (const dir of ['news', 'kalender']) await mkdir(`${OUT}/${dir}`, { recursive: true });

const sportsDbRound = async (id, r, year, tries) => {
  const { events } = await get(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${id}&r=${r}&s=${year}-${year + 1}`, { tries });
  await sleep(3000); // höchstens 30 Anfragen pro Minute
  return (events ?? []).map((e) => fromSportsDb(e));
};

/** Endstände der letzten Tage mit der zweiten Quelle abgleichen, beim ersten Mal der letzten zwei Wochen. */
async function crosscheck(cfg, year, matches, previous) {
  const known = previous?.season === year ? previous.corrections : null;
  const recent = (m) => m.status === 'final' && Date.now() - Date.parse(m.utc) < (known ? 3 : 14) * 864e5;
  const second = [];
  for (const r of new Set(matches.filter(recent).map((m) => m.round))) {
    const ms = await sportsDbRound(cfg.crosscheck, r, year, 1).catch(() => null);
    if (!ms) break; // gedrosselt, beim nächsten Lauf wieder
    second.push(...ms.map((m) => ({ ...m, home: resolve(m.home.name).slug, away: resolve(m.away.name).slug })));
  }
  return { ...known, ...corrections(matches, second) };
}

async function load(cfg, year, previous) {
  if (cfg.provider === 'openligadb') {
    const raw = await get(`https://api.openligadb.de/getmatchdata/${cfg.id}/${year}`);
    return { matches: raw.map((m) => fromOpenLiga(m)), roundsAt: undefined };
  }
  const prev = previous?.season === year ? previous : null;
  const rounds = roundsToFetch(prev, cfg.rounds);
  const fresh = new Map();
  for (const r of rounds) {
    try {
      fresh.set(r, await sportsDbRound(cfg.id, r, year, prev ? 1 : 4));
    } catch (e) {
      if (!prev) throw e;
      console.warn(`${cfg.key}: Spieltag ${r} folgt beim nächsten Lauf (${e.message})`);
      break;
    }
  }
  const kept = (prev?.matches ?? []).filter((m) => !fresh.get(m.round)?.length);
  return { kept, matches: [...fresh.values()].flat(), roundsAt: { ...prev?.roundsAt, ...Object.fromEntries([...fresh.keys()].map((r) => [r, stamp])) } };
}

const leagues = JSON.parse(await readFile('config/leagues.json', 'utf8'));
const index = [];
/* Stärken der Vorsaison als Startwert der Prognose. Beim Saisonwechsel kommen sie aus dem letzten Stand der alten Saison. */
const past = JSON.parse(await readFile('config/strengths.json', 'utf8'));
for (const [year, all] of Object.entries((await read('strengths.json')) ?? {})) past[year] = { ...past[year], ...all };
/** Erwartete Tore der DEL aus der Statistik des letzten Laufs */
async function withXg(league) {
  if (league.key !== 'del') return league;
  const xg = new Map();
  for (const t of league.teams) {
    const log = await read(`log/del/${t.slug}.json`);
    if (log?.season !== league.season) continue;
    const [own, other] = ['xgf', 'xga'].map((c) => log.tcols.indexOf(c));
    for (const g of Object.values(log.games)) if (g.home && g.t[own] + g.t[other] > 0) xg.set(`${t.slug}/${g.opp}/${g.date}`, [g.t[own], g.t[other]]);
  }
  return { ...league, matches: league.matches.map((m) => ({ ...m, xg: xg.get(`${m.home}/${m.away}/${m.utc.slice(0, 10)}`) })) };
}
const failed = [];

for (const cfg of leagues) {
  const file = `league-${cfg.key}.json`;
  let data = await read(file);
  try {
    let year = season;
    let got = await load(cfg, year, data);
    // Im Sommer ist die neue Saison oft noch leer.
    if (!got.matches.length && !got.kept?.length) got = await load(cfg, --year, data);
    if (!got.matches.length && !got.kept?.length) throw new Error('keine Spiele');

    const teams = new Map();
    const use = (t) => {
      const team = resolve(t.name, t.short);
      teams.set(team.slug, { slug: team.slug, name: team.name, short: team.short, nick: nickOf(team.slug), colors: team.colors, links: linksOf(team.slug) });
      return team.slug;
    };
    for (const t of got.kept?.length ? data.teams : []) teams.set(t.slug, t);
    let matches = got.matches.map((m) => ({ ...m, home: use(m.home), away: use(m.away) }));
    const fixes = cfg.crosscheck ? await crosscheck(cfg, year, matches, data) : undefined;
    // Verlegte Spielorte, die die Quelle nicht kennt
    const place = (m) => ({ ...m, venue: cfg.venues?.[`${m.home}/${m.away}`] ?? m.venue });
    if (fixes) matches = correct(matches, fixes);
    if (data?.season === year - 1) (past[year - 1] ??= {})[cfg.key] = review(await withXg(data));
    data = {
      key: cfg.key, name: cfg.name, sport: cfg.sport, provider: cfg.provider, season: year,
      updatedAt: stamp, roundsAt: got.roundsAt, corrections: fixes,
      zones: cfg.zones ?? [], split: cfg.split, adjustments: cfg.adjustments?.[year] ?? {}, goals: cfg.goals,
      teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name, 'de')),
      matches: markTentative(cfg, [...(got.kept ?? []), ...matches].map(place)).sort((a, b) => a.utc.localeCompare(b.utc)),
    };
    data.forecast = forecast({ ...(await withXg(data)), playoffs: cfg.playoffs }, { start: startValues(data, past[year - 1], leagues) });
    for (const t of data.teams) await writeFile(`${OUT}/kalender/${t.slug}.ics`, calendar(data, t));
    await write(file, data);
    console.log(`${cfg.key}: ${data.matches.length} Spiele, ${data.teams.length} Vereine`);
  } catch (e) {
    failed.push(cfg.key);
    console.warn(`${cfg.key}: ${e.message}`);
  }
  if (data) index.push({ key: data.key, name: data.name, sport: data.sport, teams: data.teams });
}
if (!index.length) throw new Error('Keine einzige Liga geladen');
await write('strengths.json', past);
await write('index.json', { updatedAt: stamp, leagues: index });

// Nachrichten: wichtige Vereine immer, der Rest reihum, damit keine Quelle überlastet wird.
const entries = index.flatMap((l) => l.teams.map((team) => ({ team, league: leagues.find((c) => c.key === l.key) })));
const rest = entries.filter((e) => !priority.includes(e.team.slug));
const SLICES = 9;
const slot = Math.floor(now.getTime() / (20 * 6e4)) % SLICES;
const todo = [];
let extra = 12; // Vereine ganz ohne News vorziehen, etwa Aufsteiger
for (const [i, e] of rest.entries()) {
  const empty = !(await read(`news/${e.team.slug}.json`))?.updatedAt;
  if (i % SLICES === slot || process.env.ALL_NEWS === 'true' || (empty && extra-- > 0)) todo.push(e);
}
todo.unshift(...entries.filter((e) => priority.includes(e.team.slug)));

const cache = new Map();
/** Bing antwortet unter Last mit einer leeren Seite statt mit einem Fehler. */
async function bingText(url) {
  for (let i = 0; i < 3; i++) {
    const body = await get(url, { as: 'text', tries: 2 });
    if (body.includes('<rss')) return body;
    await sleep(4000 * (i + 1));
  }
  throw new Error('leere Antwort');
}
const fetchText = (url) => cache.get(url) ?? cache.set(url, get(url, { as: 'text', tries: 2 })).get(url);

const RULES = 2; // hochzählen, wenn die Vereinsprüfung strenger wird: alte Treffer werden dann neu geprüft
const bingUrl = ({ q, order, lang }) => {
  const p = new URLSearchParams({ q, format: 'rss', setlang: lang ?? 'de', cc: lang === 'en' ? 'us' : 'de' });
  if (order !== 'best') p.set('qft', 'sortbydate="1"');
  return `https://www.bing.com/news/search?${p}`;
};

for (const { team, league } of todo) {
  const file = `news/${team.slug}.json`;
  const old = await read(file);
  const cfg = newsConfig(team, league.sport);
  const [first, ...others] = cfg.queries;
  const all = process.env.ALL_NEWS === 'true' || old?.rules !== RULES;
  const turn = Math.floor(now.getTime() / (20 * 6e4)) * 2;
  const queries = all ? cfg.queries : [first, ...new Set([0, 1].map((n) => others[(turn + n) % others.length]).filter(Boolean))];
  const sources = [...queries.map((q) => ({ url: bingUrl(q), source: 'Bing News', bing: true })), ...cfg.feeds, ...(league.feeds ?? [])];
  const fresh = [];
  let ok = 0;
  for (const s of sources) {
    try {
      const url = s.youtube ? `https://www.youtube.com/feeds/videos.xml?channel_id=${s.youtube}` : s.url;
      const body = await (s.bing ? bingText(url) : fetchText(url));
      const items = s.youtube ? parseYouTube(body, s.source) : parseRss(body, s.source);
      if (s.bing) for (const i of items) i.date = fromBing(i.date, now.getTime());
      fresh.push(...items.filter((i) => s.all || s.youtube || relevant(i, cfg)));
      ok++;
    } catch (e) {
      console.warn(`News ${team.slug}, ${s.source}: ${e.message}`);
    }
    if (s.bing) await sleep(1500);
  }
  // Artikel aus der Zeit vor der Korrektur einmalig nachziehen. Bing nennt nur Minuten, Feeds auch Sekunden, außer dieblaue24.
  if (old && !old.clock) for (const i of old.items)
    if (i.kind === 'article' && i.source !== 'dieblaue24' && Date.parse(i.date) % 6e4 === 0) i.date = fromBing(i.date, now.getTime());
  const kept = (old?.items ?? []).filter((i) => old.rules === RULES || i.kind === 'video' || cfg.feeds.some((f) => f.source === i.source) || relevant(i, cfg));
  if (ok || !old) await write(file, { updatedAt: ok ? stamp : null, rules: ok ? RULES : undefined, clock: 1, items: merge(kept, fresh) });
}
console.log(`Nachrichten für ${todo.length} Vereine aktualisiert`);
if (failed.length === leagues.length) process.exitCode = 1;
