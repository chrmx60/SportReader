/**
 * Sportarten ohne Vereine (config/series.json). Je Sportart:
 *   sport/<kürzel>.json         Termine und Wertungen
 *   sport/<kürzel>/<termin>.json  Ergebnisse eines Termins
 *   news/<kürzel>.json          Nachrichten
 *   kalender/<kürzel>.ics       Kalender-Abo
 * Jede Quelle ist ein Modul in scripts/providers. Format und Anleitung: docs/sportarten.md.
 * Fällt eine Quelle aus, bleibt der letzte Stand stehen.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { learn } from '../config/teams.mjs';
import { bingText, bingUrl } from './lib/bing.mjs';
import { cupCalendar, seriesCalendar } from './lib/calendar.mjs';
import { pokalForecast } from './lib/pokalcast.mjs';
import { seriesForecast } from './lib/seriescast.mjs';
import { get, sleep } from './lib/http.mjs';
import { save } from './lib/save.mjs';
import { oldest } from './lib/turn.mjs';
import { choose, sourceList } from './lib/sources.mjs';
import { fromBing, merge, parseRss, parseYouTube, relevant } from './lib/news.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const now = Date.now();
const stamp = new Date(now).toISOString();
const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const write = (f, d) => save(`${OUT}/${f}`, JSON.stringify(d));
learn(await read('clubs.json'));
const only = process.argv[2];
/** Ligen brauchen von hier nur die News, Spiele und Tabelle kommen aus update.mjs. */
const leagues = JSON.parse(await readFile('config/league-pages.json', 'utf8')).filter((c) => !only || c.key === only);
const all = JSON.parse(await readFile('config/series.json', 'utf8')).filter((c) => !only || c.key === only);

/** Neu gerechnet wird nur, wenn sich Termine, Stände oder Ergebnisse geändert haben. */
async function outlook(cfg, dir, events, rankings, previous, changed) {
  if (!changed && previous?.forecast && JSON.stringify([events, rankings]) === JSON.stringify([previous.events, previous.rankings])) return previous.forecast;
  const files = new Map();
  for (const e of events) if (e.top) { const f = await read(`${dir}/${e.id}.json`); if (f) files.set(e.id, f); }
  const list = seriesForecast(cfg.key, { events, rankings }, files);
  return list.length ? list : undefined;
}

async function results(cfg) {
  const { load } = await import(`./providers/${cfg.provider}.mjs`);
  const dir = `sport/${cfg.key}`;
  await mkdir(`${OUT}/${dir}`, { recursive: true });
  const previous = await read(`${dir}.json`);
  const { events, rankings, details, state, cup } = await load(cfg, {
    previous, state: (await read(`${dir}/_state.json`)) ?? {}, now,
    detail: (id) => read(`${dir}/${id}.json`),
    max: Number(process.env.SERIES_MAX ?? 6), // Ergebnisse pro Lauf, der Rest folgt beim nächsten
  });
  for (const [id, file] of details) await write(`${dir}/${id}.json`, file);
  // Für die Prognose eines Pokals braucht es die Ligen seiner Vereine.
  const forecast = cup ? cfg.leagues && pokalForecast(cup, await Promise.all(cfg.leagues.map((l) => read(`league-${l}.json`)))) : await outlook(cfg, dir, events, rankings, previous, details.size > 0);
  await write(`${dir}.json`, { key: cfg.key, updatedAt: stamp, events, rankings, cup, forecast });
  await write(`${dir}/_state.json`, state);
  await mkdir(`${OUT}/kalender`, { recursive: true });
  await save(`${OUT}/kalender/${cfg.key}.ics`, cup ? cupCalendar(cfg, cup) : seriesCalendar(cfg, events));
  console.log(`${cfg.key}: ${cup ? `${cup.matches.length} Spiele` : `${events.length} Termine, ${details.size} Ergebnisse neu`}`);
}

const RULES = 1; // hochzählen, wenn `strong` oder `weak` strenger wird
// Englische Suchbegriffe und Muster liegen getrennt in config/news-en.json.
const en = JSON.parse(await readFile('config/news-en.json', 'utf8'));
const queriesOf = (cfg) => [...cfg.news.queries, ...(en[cfg.key]?.queries ?? []).map((q) => ({ q, lang: 'en' }))];
const ruleOf = ({ key, news: { strong, weak, context } }) => ({ never: en[key]?.never && new RegExp(en[key].never, 'iu'), strong: new RegExp([strong, en[key]?.strong].filter(Boolean).map((p) => `(?:${p})`).join('|'), 'iu'), weak: weak && new RegExp(weak, 'u'), context: context && new RegExp(context, 'iu') });
async function news(cfg, turn) {
  await mkdir(`${OUT}/news`, { recursive: true });
  const old = await read(`news/${cfg.key}.json`);
  const { feeds = [] } = cfg.news;
  const queries = queriesOf(cfg);
  const rule = ruleOf(cfg);
  const now2 = old?.updatedAt ? choose(queries, turn) : queries;
  const fresh = [];
  let ok = 0;
  for (const s of [...now2.map((q) => ({ url: bingUrl(q), source: 'Bing News', bing: true })), ...feeds]) {
    try {
      const url = s.youtube ? `https://www.youtube.com/feeds/videos.xml?channel_id=${s.youtube}` : s.url;
      const body = await (s.bing ? bingText(url) : get(url, { as: 'text', tries: 2 }));
      const items = s.youtube ? parseYouTube(body, s.source) : parseRss(body, s.source);
      if (s.bing) for (const i of items) i.date = fromBing(i.date, now);
      // Ein Feed der Sportart passt immer, Treffer der Suche werden geprüft.
      // Bei Ligen gilt das nur für Feeds mit `all`, kicker schreibt unter Eishockey über DEL und NHL.
      fresh.push(...items.filter((i) => s.youtube || ((cfg.provider ? !s.bing : s.all) ? !rule.never?.test(i.title) : relevant(i, rule))));
      ok++;
    } catch (e) {
      console.warn(`News ${cfg.key}, ${s.source}: ${e.message}`);
    }
    if (s.bing) await sleep(1500);
  }
  const kept = (old?.items ?? []).filter((i) => !rule.never?.test(i.title)).filter((i) => old.rules === RULES || i.kind === 'video' || relevant(i, rule));
  if (!ok) await write(`news/${cfg.key}.json`, { updatedAt: null, items: [], ...old, triedAt: stamp });
  else await write(`news/${cfg.key}.json`, { updatedAt: stamp, rules: RULES, clock: 1, items: merge(kept, fresh) });
  console.log(`${cfg.key}: ${fresh.length} Nachrichten geladen`);
}

const turn = Math.floor(now / (15 * 6e4));
await mkdir(`${OUT}/sources`, { recursive: true });
for (const cfg of all) {
  await write(`sources/${cfg.key}.json`, sourceList({ ...cfg.news, queries: queriesOf(cfg), ...ruleOf(cfg) }, [], true));
  await results(cfg).catch((e) => console.warn(`${cfg.key}: ${e.message}`));
}
for (const cfg of leagues) await write(`sources/${cfg.key}.json`, sourceList({ ...cfg.news, queries: queriesOf(cfg), ...ruleOf(cfg) }));
// Nachrichten für fünf Sportarten und Ligen pro Lauf, zuerst die, die am längsten warten.
for (const cfg of await oldest([...all, ...leagues], Number(process.env.SERIES_NEWS ?? 5), (c) => read(`news/${c.key}.json`))) await news(cfg, turn);
