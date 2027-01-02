/**
 * Holt Spiele und Nachrichten und schreibt sie als JSON nach public/data.
 * Fällt eine Quelle aus, bleibt der letzte Stand stehen.
 * Nur einzelne Ligen laden, samt News für alle ihre Vereine: ONLY=bbl,del2 npm run data
 */
import { mkdir, readFile, rm } from 'node:fs/promises';
import { save } from './lib/save.mjs';
import { enough, idsOf, nextStep } from './lib/season.mjs';
import { oldest } from './lib/turn.mjs';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { correct, corrections, fromSportsDb, groupStages, inGroups, nameRounds, roundsOf, roundsToFetch, shareRounds } from './lib/sportsdb.mjs';
import { readBoxes, withBoxes } from './lib/boxes.mjs';
import { covered, gameLogs, missing } from './lib/gamelog.mjs';
import { markTentative } from './lib/tentative.mjs';
import { addScorers, keepScorers } from './lib/scorers.mjs';
import { get, sleep } from './lib/http.mjs';
import { bingText, bingUrl } from './lib/bing.mjs';
import { fromBing, merge, parseRss, parseYouTube, relevant } from './lib/news.mjs';
import { bracketOdds, forecast, promotion } from './lib/forecast.mjs';
import { pages } from './lib/wiki.mjs';
import { calendar } from './lib/calendar.mjs';
import { pushMatches, pushNews } from './lib/push.mjs';
import { fitZones, identify, remember, shown } from './lib/clubs.mjs';
import { choose, sourceList } from './lib/sources.mjs';
import { kindOf, learn, linksOf, nickOf, newsConfig, priority, resolve } from '../config/teams.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const now = new Date();
const stamp = now.toISOString();
const only = process.env.ONLY?.split(',');
const season = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;

const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const write = (f, d) => save(`${OUT}/${f}`, JSON.stringify(d));
for (const dir of ['news', 'kalender', 'next']) await mkdir(`${OUT}/${dir}`, { recursive: true });

let clubs = (await read('clubs.json')) ?? [];
const icons = new Map(); // Logo und Name aus den Spieldaten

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
    second.push(...ms.map((m) => ({ ...m, home: resolve(m.home.name, '', kindOf(cfg)).slug, away: resolve(m.away.name, '', kindOf(cfg)).slug })));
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

/** Alle Spiele einer Saison bei OpenLigaDB, wie sie dort stehen. Manche Wettbewerbe bekommen jedes Jahr ein neues Kürzel. */
async function openLigaRaw(name, year) {
  for (const id of idsOf(name, year)) {
    const raw = await get(`https://api.openligadb.de/getmatchdata/${id}/${year}`);
    if (raw.length) return raw;
  }
  return [];
}
const openLiga = async (cfg, year) => (await openLigaRaw(cfg.id, year)).map((m) => fromOpenLiga(m));

/** Torschützen und Zwischenstände von OpenLigaDB für eine Liga, deren Spielplan von TheSportsDB kommt. */
async function withScorers(cfg, year, matches, before) {
  const raw = await openLigaRaw(cfg.scorers, year).catch((e) => console.warn(`${cfg.key}, Torschützen: ${e.message}`));
  return raw?.length ? addScorers(matches, raw, (t) => resolve(t.teamName, t.shortName, kindOf(cfg)).slug) : keepScorers(matches, before);
}

/**
 * Neue Saison bei TheSportsDB. Ihr Spielplan entsteht in next/<liga>.json über mehrere Läufe,
 * bis dahin bleibt die alte Saison stehen. Ergebnis: der fertige Spielplan oder null.
 */
async function upcoming(cfg, year, previous) {
  const file = `next/${cfg.key}.json`;
  const old = await read(file);
  let stage = old?.season === year ? old : { season: year, matches: [], roundsAt: {} };
  const all = roundsOf(cfg);
  const step = nextStep(stage, all, now.getTime());
  if (step.restart) stage = { season: year, matches: [], roundsAt: {} };
  for (const r of step.rounds) {
    const ms = await sportsDbRound(cfg.id, r, year, 1, cfg.oneYear ? year : undefined).catch((e) => console.warn(`${cfg.key}, neue Saison: ${e.message}`));
    if (!ms) break;
    stage.askedAt = stamp;
    if (!stage.matches.length && !ms.length) break; // noch kein Spielplan
    stage.roundsAt[r] = stamp;
    stage.matches.push(...ms);
  }
  const matches = nameRounds(cfg, inGroups(cfg, stage.matches));
  if (all.every((r) => stage.roundsAt[r]) && enough(matches, previous, now.getTime())) return { matches, roundsAt: stage.roundsAt };
  await write(file, stage);
  return null;
}

async function load(cfg, year, previous) {
  if (cfg.provider === 'openligadb') return { matches: await openLiga(cfg, year), roundsAt: undefined };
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
if (!clubs.length) clubs = remember([], (await Promise.all(leagues.map(async (l) => ({ ...(await read(`league-${l.key}.json`)), women: l.women })))).filter((l) => l.teams));
learn(clubs);
const searches = { left: 20 }; // Suchen nach neuen Vereinen pro Lauf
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
    let got;
    if (data && data.season < season) {
      // Die alte Saison bleibt, bis der neue Spielplan steht.
      got = cfg.provider === 'openligadb' ? await load(cfg, season, data) : await upcoming(cfg, season, data);
      if (!got || !enough(got.matches, data, now.getTime())) got = await load(cfg, year = data.season, data);
      else console.log(`${cfg.key}: neue Saison ${season}`);
    } else {
      got = await load(cfg, year, data);
      if (!data && !got.matches.length) got = await load(cfg, --year, data);
    }
    if (!got.matches.length && !got.kept?.length) throw new Error('keine Spiele');

    await identify(cfg, got.matches.flatMap((m) => [m.home, m.away]), clubs, stamp, searches);
    const teams = new Map();
    const use = (t) => {
      const team = resolve(t.name, t.short, kindOf(cfg));
      icons.set(team.slug, { name: t.name, url: t.icon, id: t.id });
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
    matches = [...(got.kept ?? []), ...matches];
    if (cfg.scorers) matches = await withScorers(cfg, year, matches, before);
    const { zones, goals } = fitZones(cfg, teams.size);
    const directory = new Map(clubs.map((c) => [c.slug, c]));
    data = {
      key: cfg.key, name: cfg.name, sport: cfg.sport, provider: cfg.provider, season: year,
      live: cfg.provider === 'thesportsdb' ? `id=${cfg.id}&s=${cfg.oneYear ? year : `${year}-${year + 1}`}` : undefined,
      updatedAt: stamp, roundsAt: got.roundsAt, corrections: fixes,
      zones, cup: cfg.cup, short: cfg.short, split: cfg.split, duel: cfg.duel, wins: cfg.wins, series: cfg.series, regulation: cfg.regulation, conferences: cfg.conferences, spots: cfg.spots, adjustments: cfg.adjustments?.[year] ?? {}, goals,
      teams: [...teams.values()].map((t) => shown(t, directory)).sort((a, b) => a.name.localeCompare(b.name, 'de')),
      matches: markTentative(cfg, matches.map(place)).sort((a, b) => a.utc.localeCompare(b.utc)),
    };
    if (cfg.gamelog) await fillGaps(cfg, data, got.logAt);
    if (cfg.boxes) await fillBoxes(cfg, data, got.logAt, before);
    data.stages = groupStages(cfg, data.matches);
    const full = { ...(await withXg(data)), playoffs: cfg.playoffs };
    data.forecast = cfg.goals && forecast(full);
    data.bracket = data.forecast && cfg.playoffs?.byes ? bracketOdds(full, data.forecast) : undefined;
    await write(file, data);
    if (year === season) await rm(`${OUT}/next/${cfg.key}.json`, { force: true });
    console.log(`${cfg.key}: ${data.matches.length} Spiele, ${data.teams.length} Vereine`);
  } catch (e) {
    failed.push(cfg.key);
    console.warn(`${cfg.key}: ${e.message}`);
  }
  if (data) { loaded.push(data); index.push({ key: data.key, name: data.name, sport: data.sport, cup: data.cup, season: data.season, women: cfg.women, teams: data.teams }); }
}
if (!index.length) throw new Error('Keine einzige Liga geladen');
// Zwei Meister spielen den Aufstieg aus: Die Chance ergibt sich erst, wenn beide Ligen feststehen.
for (const cfg of leagues.filter((l) => l.playoff)) {
  const pair = [cfg.key, cfg.playoff].map((k) => loaded.find((l) => l.key === k));
  if (!pair.every((l) => l?.forecast)) continue;
  for (const [i, up] of promotion(pair).entries()) {
    const { goals, forecast: all, key } = pair[i];
    for (const [slug, f] of Object.entries(all)) f.up = up[slug] ?? 0;
    pair[i].goals = [goals[0], { label: 'Aufstieg', stage: 'up' }, ...goals.slice(1).filter((g) => g.stage !== 'up')];
    await write(`league-${key}.json`, pair[i]);
  }
}
// Wer gerade in keiner Liga der App steht, bleibt mit News, Kanälen und Kalender-Abo erhalten.
clubs = remember(clubs, index, icons);
await write('clubs.json', clubs);
learn(clubs);
const active = new Set(index.flatMap((l) => l.teams).map((t) => t.slug));
const former = clubs.filter((c) => c.last && !active.has(c.slug)).map((c) => ({ ...shown({ slug: c.slug, name: c.name, short: c.short, nick: nickOf(c.slug), colors: c.colors, links: linksOf(c.slug) }, new Map([[c.slug, c]])), sport: leagues.find((l) => l.key === c.last.key)?.sport, last: c.last.key }));
// Nationale Pokale kommen aus scripts/series.mjs, hier zählt der Stand des letzten Laufs.
const cups = {};
const known = new Set(clubs.filter((c) => c.last).map((c) => c.slug));
for (const c of JSON.parse(await readFile('config/series.json', 'utf8').catch(() => '[]'))) {
  if (!c.cup || c.teams !== 'club') continue;
  const cup = (await read(`sport/${c.key}.json`))?.cup;
  if (!cup) continue;
  cups[c.key] = cup.teams.map((t) => t.slug).filter((s) => known.has(s));
  loaded.push({ name: c.name, season: cup.season, sport: cup.sport, teams: cup.teams, matches: cup.matches });
}
await write('index.json', { updatedAt: stamp, leagues: index, cups, former });
for (const t of new Map(index.flatMap((l) => l.teams).map((t) => [t.slug, t])).values()) await save(`${OUT}/kalender/${t.slug}.ics`, calendar(loaded.filter((l) => l.teams.some((x) => x.slug === t.slug)), t));

// Nachrichten: wichtige Vereine immer, der Rest der Reihe nach, damit keine Quelle überlastet wird.
const entries = [...new Map([...index].sort((a, b) => Number(!!b.cup) - Number(!!a.cup)).flatMap((l) => l.teams.map((team) => [team.slug, { team, league: leagues.find((c) => c.key === l.key) }]))).values()];
for (const team of former) entries.push({ team, league: leagues.find((c) => c.key === team.last) ?? { sport: team.sport } });
// Quellen für die sofortige Suche in der App
await mkdir(`${OUT}/sources`, { recursive: true });
for (const { team, league } of entries) await write(`sources/${team.slug}.json`, sourceList(newsConfig(team, league.sport), league.feeds));
const rest = entries.filter((e) => !priority.includes(e.team.slug));
// Zwei Runden nebeneinander, damit ausländische Ligen die übrigen nicht ausbremsen. Zuerst, wer am längsten wartet.
const todo = [];
for (const [list, size] of [[rest.filter((e) => !e.league.abroad), 16], [rest.filter((e) => e.league.abroad), 12]])
  todo.push(...await oldest(list, process.env.ALL_NEWS === 'true' ? Infinity : size, (e) => read(`news/${e.team.slug}.json`)));
todo.unshift(...entries.filter((e) => priority.includes(e.team.slug)));
if (only) todo.splice(0, Infinity, ...entries.filter((e) => only.includes(e.league.key)));

const cache = new Map();
const fetchText = (url) => cache.get(url) ?? cache.set(url, get(url, { as: 'text', tries: 2 })).get(url);

const RULES = 2; // hochzählen, wenn die Vereinsprüfung strenger wird: alte Treffer werden dann neu geprüft
for (const { team, league } of todo) {
  const file = `news/${team.slug}.json`;
  const old = await read(file);
  const cfg = newsConfig(team, league.sport);
  const all = process.env.ALL_NEWS === 'true' || old?.rules !== RULES;
  const queries = all ? cfg.queries : choose(cfg.queries, Math.floor(now.getTime() / (15 * 6e4)));
  const sources = [...queries.map((q) => ({ url: bingUrl(q), source: 'Bing News', bing: true })), ...cfg.feeds, ...(league.feeds ?? [])];
  const fresh = [];
  let ok = 0;
  for (const s of sources) {
    try {
      const url = s.youtube ? `https://www.youtube.com/feeds/videos.xml?channel_id=${s.youtube}` : s.url;
      const body = await (s.bing ? bingText(url) : fetchText(url));
      const items = s.youtube ? parseYouTube(body, s.source) : parseRss(body, s.source);
      if (s.bing) for (const i of items) i.date = fromBing(i.date, now.getTime());
      fresh.push(...items.filter((i) => s.youtube || (s.all ? !cfg.never?.test(i.title) : relevant(i, cfg))));
      ok++;
    } catch (e) {
      console.warn(`News ${team.slug}, ${s.source}: ${e.message}`);
    }
    if (s.bing) await sleep(1500);
  }
  // Artikel aus der Zeit vor der Korrektur einmalig nachziehen. Bing nennt nur Minuten, Feeds auch Sekunden, außer dieblaue24.
  if (old && !old.clock) for (const i of old.items)
    if (i.kind === 'article' && i.source !== 'dieblaue24' && Date.parse(i.date) % 6e4 === 0) i.date = fromBing(i.date, now.getTime());
  const kept = (old?.items ?? []).filter((i) => !cfg.never?.test(i.title)).filter((i) => old.rules === RULES || i.kind === 'video' || cfg.feeds.some((f) => f.source === i.source) || relevant(i, cfg));
  if (old && !ok) await write(file, { ...old, triedAt: stamp });
  if (ok || !old) await write(file, { updatedAt: ok ? stamp : null, triedAt: ok ? undefined : stamp, rules: ok ? RULES : undefined, clock: 1, items: merge(kept, fresh) });
}
console.log(`Nachrichten für ${todo.length} Vereine aktualisiert`);
// Für die Mitteilungen aufs Gerät
const latest = {};
for (const { team } of entries) latest[team.slug] = pushNews((await read(`news/${team.slug}.json`))?.items ?? [], now.getTime());
const withSource = loaded.map((l) => {
  const cfg = leagues.find((c) => c.key === l.key && c.provider === 'thesportsdb');
  return cfg ? { ...l, source: { id: cfg.id, span: cfg.oneYear ? l.season : `${l.season}-${l.season + 1}` } } : l;
});
await write('push.json', { updatedAt: stamp, names: Object.fromEntries(entries.map(({ team }) => [team.slug, team.name])), matches: pushMatches(withSource, now.getTime()), news: latest });
if (failed.length === leagues.length) process.exitCode = 1;
