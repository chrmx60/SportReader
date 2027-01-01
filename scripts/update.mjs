/**
 * Holt Spiele und Nachrichten und schreibt sie als JSON nach public/data.
 * Fällt eine Quelle aus, bleibt der letzte Stand stehen.
 * Nur einzelne Ligen laden, samt News für alle ihre Vereine: ONLY=bbl,del2 npm run data
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { correct, corrections, fromSportsDb, groupStages, inGroups, nameRounds, roundsOf, roundsToFetch, shareRounds } from './lib/sportsdb.mjs';
import { readBoxes, withBoxes } from './lib/boxes.mjs';
import { covered, gameLogs, missing } from './lib/gamelog.mjs';
import { markTentative } from './lib/tentative.mjs';
import { get, sleep } from './lib/http.mjs';
import { bingText, bingUrl } from './lib/bing.mjs';
import { fromBing, merge, parseRss, parseYouTube, relevant } from './lib/news.mjs';
import { bracketOdds, forecast } from './lib/forecast.mjs';
import { pages } from './lib/wiki.mjs';
import { calendar } from './lib/calendar.mjs';
import { sourceList } from './lib/sources.mjs';
import { linksOf, nickOf, newsConfig, priority, resolve } from '../config/teams.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const now = new Date();
const stamp = now.toISOString();
const only = process.env.ONLY?.split(',');
const season = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const write = (f, d) => writeFile(`${OUT}/${f}`, JSON.stringify(d));
for (const dir of ['news', 'kalender']) await mkdir(`${OUT}/${dir}`, { recursive: true });

const sportsDbRound = async (id, r, year, tries, span = `${year}-${year + 1}`) => {
  const { events } = await get(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=${id}&r=${r}&s=${span}`, { tries });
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

/** Spiele, die TheSportsDB nicht nennt, aus Wikipedia. Alle sechs Stunden ein Abruf, nach einem solchen Spiel öfter. */
async function fillGaps(cfg, data, last) {
  const own = data.matches.filter((m) => !m.id.startsWith('w'));
  const extra = data.matches.filter((m) => m.id.startsWith('w'));
  const age = now.getTime() - (Date.parse(last ?? 0) || 0);
  const due = extra.some((m) => m.status === 'postponed' || (m.status === 'scheduled' && Date.parse(m.utc) < now.getTime()));
  let list = extra;
  data.logAt = last;
  if (age > (due ? 1 : 6) * 36e5) try {
    const names = new Map(data.teams.map((t) => [cfg.gamelog[t.slug] ?? t.name, t.slug]));
    const log = (await gameLogs([...names.keys()], data.season)).map((g) => ({ ...g, home: names.get(g.home), away: names.get(g.away) }));
    if (log.length < data.teams.length * 40) throw new Error(`nur ${log.length} Zeilen`);
    list = missing(log, own, now.getTime());
    data.logAt = stamp;
  } catch (e) {
    console.warn(`${cfg.key}: Ergänzung aus Wikipedia folgt später (${e.message})`);
  }
  data.matches = [...own, ...list.filter((m) => !covered(m, own))].sort((a, b) => a.utc.localeCompare(b.utc));
}

/** Viertel und fehlende Spiele aus Wikipedia, alle sechs Stunden ein Abruf. Dazwischen gilt, was schon bekannt war. */
async function fillBoxes(cfg, data, last, before) {
  let boxes = before.filter((m) => m.periods).map((m) => ({ ...m, overtime: !!m.decided }));
  data.logAt = last;
  if (now.getTime() - (Date.parse(last ?? 0) || 0) > 6 * 36e5) try {
    const title = `${data.season}–${String(data.season + 1).slice(2)} ${cfg.boxes}`;
    const known = new Set(data.teams.map((t) => t.slug));
    const read = readBoxes((await pages([title], { lang: 'en' })).get(title)?.text ?? '', (n) => { const { slug } = resolve(n); return known.has(slug) ? slug : null; });
    if (!read.length) throw new Error('keine Spiele im Artikel');
    boxes = read;
    data.logAt = stamp;
  } catch (e) {
    console.warn(`${cfg.key}: Ergänzung aus Wikipedia folgt später (${e.message})`);
  }
  data.matches = withBoxes(data.matches, boxes).sort((a, b) => a.utc.localeCompare(b.utc));
}

async function load(cfg, year, previous) {
  if (cfg.provider === 'openligadb') {
    const raw = await get(`https://api.openligadb.de/getmatchdata/${cfg.id}/${year}`);
    return { matches: raw.map((m) => fromOpenLiga(m)), roundsAt: undefined };
  }
  const prev = previous?.season === year ? previous : null;
  const rounds = prev ? plan.get(cfg.key) : roundsToFetch(null, roundsOf(cfg));
  const fresh = new Map();
  for (const r of rounds) {
    try {
      fresh.set(r, await sportsDbRound(cfg.id, r, year, prev ? 1 : 4, cfg.oneYear ? year : undefined));
    } catch (e) {
      if (!prev) throw e;
      console.warn(`${cfg.key}: Spieltag ${r} folgt beim nächsten Lauf (${e.message})`);
      break;
    }
  }
  const kept = (prev?.matches ?? []).filter((m) => !fresh.get(m.round)?.length);
  return { kept, logAt: prev?.logAt, matches: nameRounds(cfg, inGroups(cfg, [...fresh.values()].flat())), roundsAt: { ...prev?.roundsAt, ...Object.fromEntries([...fresh.keys()].map((r) => [r, stamp])) } };
}

const leagues = JSON.parse(await readFile('config/leagues.json', 'utf8'));
// Die freie Quelle drosselt schnell: Alle Ligen von dort teilen sich die Abrufe eines Laufs.
const plan = new Map();
{
  const files = new Map();
  for (const l of leagues) if (l.provider === 'thesportsdb') files.set(l.key, await read(`league-${l.key}.json`));
  for (const [key, rounds] of shareRounds([...files].map(([key, previous]) => ({ key, previous, total: roundsOf(leagues.find((l) => l.key === key)) })), now.getTime())) plan.set(key, rounds);
}
const index = [];
const loaded = [];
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
  if (!only || only.includes(cfg.key)) try {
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
    const before = data?.season === year ? data.matches : [];
    const fixes = cfg.crosscheck ? await crosscheck(cfg, year, matches, data) : undefined;
    // Verlegte Spielorte, die die Quelle nicht kennt
    const place = (m) => ({ ...m, venue: cfg.venues?.[`${m.home}/${m.away}`] ?? m.venue });
    if (fixes) matches = correct(matches, fixes);
    data = {
      key: cfg.key, name: cfg.name, sport: cfg.sport, provider: cfg.provider, season: year,
      updatedAt: stamp, roundsAt: got.roundsAt, corrections: fixes,
      zones: cfg.zones ?? [], cup: cfg.cup, short: cfg.short, split: cfg.split, duel: cfg.duel, wins: cfg.wins, series: cfg.series, regulation: cfg.regulation, conferences: cfg.conferences, spots: cfg.spots, adjustments: cfg.adjustments?.[year] ?? {}, goals: cfg.goals,
      teams: [...teams.values()].sort((a, b) => a.name.localeCompare(b.name, 'de')),
      matches: markTentative(cfg, [...(got.kept ?? []), ...matches].map(place)).sort((a, b) => a.utc.localeCompare(b.utc)),
    };
    if (cfg.gamelog) await fillGaps(cfg, data, got.logAt);
    if (cfg.boxes) await fillBoxes(cfg, data, got.logAt, before);
    data.stages = groupStages(cfg, data.matches);
    const full = { ...(await withXg(data)), playoffs: cfg.playoffs };
    data.forecast = cfg.goals && forecast(full);
    data.bracket = data.forecast && cfg.playoffs ? bracketOdds(full, data.forecast) : undefined;
    await write(file, data);
    console.log(`${cfg.key}: ${data.matches.length} Spiele, ${data.teams.length} Vereine`);
  } catch (e) {
    failed.push(cfg.key);
    console.warn(`${cfg.key}: ${e.message}`);
  }
  if (data) { loaded.push(data); index.push({ key: data.key, name: data.name, sport: data.sport, cup: data.cup, teams: data.teams }); }
}
if (!index.length) throw new Error('Keine einzige Liga geladen');
// Nationale Pokale kommen aus scripts/series.mjs, hier zählt der Stand des letzten Laufs.
const cups = {};
const known = new Set(index.flatMap((l) => l.teams).map((t) => t.slug));
for (const c of JSON.parse(await readFile('config/series.json', 'utf8').catch(() => '[]'))) {
  if (!c.cup || c.teams !== 'club') continue;
  const cup = (await read(`sport/${c.key}.json`))?.cup;
  if (!cup) continue;
  cups[c.key] = cup.teams.map((t) => t.slug).filter((s) => known.has(s));
  loaded.push({ name: c.name, season: cup.season, sport: cup.sport, teams: cup.teams, matches: cup.matches });
}
await write('index.json', { updatedAt: stamp, leagues: index, cups });
for (const t of new Map(index.flatMap((l) => l.teams).map((t) => [t.slug, t])).values()) await writeFile(`${OUT}/kalender/${t.slug}.ics`, calendar(loaded.filter((l) => l.teams.some((x) => x.slug === t.slug)), t));

// Quellen für die sofortige Suche in der App
await mkdir(`${OUT}/sources`, { recursive: true });
// Pokale zuerst, damit bei gleichem Verein die Liga gilt.
for (const l of [...index].sort((a, b) => Number(!!b.cup) - Number(!!a.cup))) for (const team of l.teams) {
  const cfg = leagues.find((c) => c.key === l.key);
  await write(`sources/${team.slug}.json`, sourceList(newsConfig(team, cfg.sport), cfg.feeds));
}

// Nachrichten: wichtige Vereine immer, der Rest reihum, damit keine Quelle überlastet wird.
const entries = [...new Map([...index].sort((a, b) => Number(!!b.cup) - Number(!!a.cup)).flatMap((l) => l.teams.map((team) => [team.slug, { team, league: leagues.find((c) => c.key === l.key) }]))).values()];
const rest = entries.filter((e) => !priority.includes(e.team.slug));
const tick = Math.floor(now.getTime() / (20 * 6e4));
const todo = [];
let extra = 12; // Vereine ganz ohne News vorziehen, etwa Aufsteiger
// Zwei Runden nebeneinander, damit ausländische Ligen die übrigen nicht ausbremsen.
for (const [list, size] of [[rest.filter((e) => !e.league.abroad), 11], [rest.filter((e) => e.league.abroad), 8]]) {
  const slices = Math.ceil(list.length / size);
  for (const [i, e] of list.entries()) {
    const empty = !(await read(`news/${e.team.slug}.json`))?.updatedAt;
    if (i % slices === tick % slices || process.env.ALL_NEWS === 'true' || (empty && extra-- > 0)) todo.push(e);
  }
}
todo.unshift(...entries.filter((e) => priority.includes(e.team.slug)));
if (only) todo.splice(0, Infinity, ...entries.filter((e) => only.includes(e.league.key)));

const cache = new Map();
const fetchText = (url) => cache.get(url) ?? cache.set(url, get(url, { as: 'text', tries: 2 })).get(url);

const RULES = 2; // hochzählen, wenn die Vereinsprüfung strenger wird: alte Treffer werden dann neu geprüft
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
