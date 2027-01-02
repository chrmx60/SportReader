/**
 * MotoGP samt Moto2 und Moto3 aus der Wikipedia (CC BY-SA 4.0).
 * Die deutsche liefert Kalender, Podest, Wertungen und alle Plätze, die englische je Grand Prix einen Artikel mit Zeiten.
 * Die Zeiten eines Rennens gelten nur, wenn das Podest übereinstimmt. Beginnzeiten kommen von TheSportsDB, meist erst kurz vorher.
 */
import { get } from '../lib/http.mjs';
import { pages } from '../lib/wiki.mjs';
import { tables } from '../lib/wikitable.mjs';
import { date, podium } from './wintersport.mjs';

const HOUR = 36e5;
const CLASSES = ['MotoGP', 'Moto2', 'Moto3'];
const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');
const plain = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/ß/g, 'ss').replace(/[^a-z0-9 -]/g, '').trim();
const slug = (s) => plain(s).replace(/[ -]+/g, '-');
const number = (s) => { const m = /\d+(?:[.,]\d+)?/.exec(s ?? ''); return m ? Number(m[0].replace(',', '.')) : null; };
const OUT = { DNF: 'Ausgefallen', NC: 'Nicht gewertet', DSQ: 'Disqualifiziert', EX: 'Disqualifiziert' };
const names = (rows) => rows.filter((r) => r.pos && r.pos <= 3).map((r) => plain(r.name)).join();

/** Ein Feld der Fahrerwertung: vorn der Platz im Rennen, hochgestellt der im Sprint. */
export function placing(raw) {
  const sup = /<sup>(.*?)<\/sup>/i.exec(raw ?? '');
  const text = (s) => (s ?? '').replace(/<[^>]*>|'''?|\{\{[^}]*\}\}/g, '').trim();
  const read = (s) => { const t = text(s); return /^\d+/.test(t) ? { pos: parseInt(t, 10) } : OUT[t.toUpperCase()] ? { pos: null, value: OUT[t.toUpperCase()] } : null; };
  return { race: read(raw?.replace(/<sup>.*?<\/sup>/gi, '')), sprint: sup && read(sup[1]) };
}
const sorted = (rows) => rows.sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));

/** Saisonartikel der deutschen Wikipedia: Termine, Ergebnisse je Klasse und Wertungen */
export function parse(text, season) {
  const all = tables(text);
  const of = (cls, name) => all.find((t) => t.path[0] === `${cls}-Klasse` && t.heading === name && t.rows.length > 2);
  const events = [], details = new Map();
  const grids = CLASSES.map((c) => of(c, 'Fahrerwertung'));
  const calendar = CLASSES.map((c) => (of(c, 'Rennergebnisse')?.rows ?? []).filter((r) => /^\d+$/.test(r[0].text)));
  calendar[0].forEach((r, i) => {
    const day = date(`${r[1].text}${season}`, season);
    if (!day) return;
    // Flaggen von Regionen wie Katalonien kennt der Leser der Tabellen nicht, der Name steht dann hinten in der Vorlage.
    const name = (r[2].text || (/\|([^|}]*)\}\}/.exec(r[2].raw)?.[1] ?? '')).replace(/^GP (?:von|der|des|vom) (?:der )?/, '');
    const id = `${season}-${slug(name)}`;
    const cancelled = r.slice(4, 7).some((c) => /abgesagt|gestrichen/i.test(c?.text ?? '')) || undefined;
    const parts = [];
    CLASSES.forEach((cls, c) => {
      const row = calendar[c][i];
      const top = cancelled || !row ? [] : podium(row.slice(4, 7));
      const field = (key) => sorted((grids[c]?.rows.slice(1) ?? []).flatMap((g) => {
        const hit = placing(g[3 + i]?.raw)[key];
        return hit ? [{ pos: hit.pos, name: g[1].text, sub: g[2].text.replace(/\n/g, ', ') || undefined, value: hit.value }] : [];
      }));
      const long = field('race');
      if (top.length > 2) parts.push({ name: c ? cls : 'Rennen', rows: names(long) === names(top) ? long : top });
      const sprint = c ? [] : field('sprint');
      if (sprint.filter((x) => x.pos).length > 2) parts.push({ name: 'Sprint', rows: sprint });
    });
    const race = Date.parse(`${day}T12:00:00Z`);
    const main = parts.find((p) => p.name === 'Rennen');
    if (parts.length) details.set(id, { parts });
    events.push({ id, season, name, place: r[3].text, start: iso(race - 48 * HOUR), end: `${day}T21:00:00Z`, cancelled, top: main?.rows.filter((x) => x.pos).slice(0, 3).map((x) => x.name) });
  });
  const table = (name, cls, heading) => {
    const rows = (of(cls, heading)?.rows.slice(1) ?? []).map((r) => ({ name: r[1].text.replace(/\n/g, ' '), sub: heading === 'Fahrerwertung' ? r[2].text.replace(/\n/g, ', ') || undefined : undefined, points: number(r.at(-1).text) })).filter((r) => r.name && r.points);
    rows.sort((a, b) => b.points - a.points);
    return { name, season, rows: rows.map((r) => ({ rank: rows.findIndex((o) => o.points === r.points) + 1, ...r })) };
  };
  const rankings = [table('MotoGP', 'MotoGP', 'Fahrerwertung'), table('Moto2', 'Moto2', 'Fahrerwertung'), table('Moto3', 'Moto3', 'Fahrerwertung'), table('Teams', 'MotoGP', 'Teamwertung'), table('Hersteller', 'MotoGP', 'Konstrukteurswertung')].filter((r) => r.rows.length > 2);
  return { events, details, rankings };
}

/** 40:53.148 und +1.996 in deutscher Schreibweise. Gründe für ein Aus kürzt die App auf „Ausgefallen“. */
function gap(text, pos) {
  const t = text.replace(/\s/g, '');
  const laps = /^\+?(\d+)laps?$/i.exec(t)?.[1];
  if (laps) return `+${laps} ${laps === '1' ? 'Runde' : 'Runden'}`;
  return /^\+?[\d:.]+$/.test(t) ? t.replace('.', ',') : pos ? undefined : 'Ausgefallen';
}
/** Artikel eines Grand Prix in der englischen Wikipedia: Zeiten je Klasse */
export function report(text) {
  const out = new Map();
  for (const t of tables(text)) {
    const head = t.rows[0].map((c) => c.text);
    const time = head.findIndex((h) => /^Time/.test(h)), rider = head.indexOf('Rider'), team = head.indexOf('Team'), laps = head.indexOf('Laps');
    const name = /Sprint/.test(t.path.join()) ? 'Sprint' : t.heading === 'MotoGP' ? 'Rennen' : t.heading;
    if (time < 0 || rider < 0 || laps < 0 || out.has(name) || !/^(Sprint|Rennen|Moto2|Moto3)$/.test(name)) continue;
    const rows = t.rows.slice(1).flatMap((r) => {
      const who = r[rider]?.text.replace(/\s*\([^)]*\)$/, '').replace(/\n.*/s, ''), pos = /^\d+$/.test(r[0].text) ? Number(r[0].text) : null;
      if (!who || r[rider] === r[0] || /^(DNS|WD)$/.test(r[0].text) || /did not start|withdr/i.test(r[time]?.text ?? '')) return [];
      const value = /^(DSQ|EX)$/.test(r[0].text) ? 'Disqualifiziert' : gap(r[time]?.text ?? '', pos);
      return [{ pos, name: who, sub: r[team]?.text.replace(/\n/g, ' ') || undefined, value }];
    });
    if (rows.filter((r) => r.pos).length > 5) out.set(name, rows);
  }
  return out;
}
/** Die Schreibweise der Namen bleibt die der Wertung. An manchen hängt sonst der ganze Text einer Fußnote. */
const spell = (rows, known) => rows.map((r) => ({ ...r, name: known.find((k) => plain(r.name).startsWith(plain(k.name)))?.name ?? r.name }));
/** Zeiten übernehmen, wo das Podest stimmt. */
export function refine(file, more) {
  return { parts: file.parts.map((p) => {
    const rows = more.get(p.name);
    if (!rows || names(rows) !== names(p.rows)) return p;
    return { ...p, timed: true, rows: spell(rows, p.rows) };
  }) };
}

const SESSIONS = [[/Free Practice (\d)$/, (m) => `${m[1]}. Training`, 0.75, { minor: true }], [/Practice$/, () => 'Training', 1, { minor: true }], [/Qualifying (\d)$/, (m) => `Qualifying ${m[1]}`, 0.25, {}], [/Sprint Race$/, () => 'Sprint', 0.5, {}], [/ GP$/, () => 'Rennen', 0.75, { main: true }]];
/** Programm eines Wochenendes. Mitternacht heißt bei der Quelle: Uhrzeit offen. */
export function program(list, event) {
  const out = list.flatMap((e) => {
    const start = Date.parse(`${(e.strTimestamp ?? '').replace(/(\+00:00|Z)$/, '')}Z`);
    const kind = SESSIONS.map(([re, ...rest]) => [re.exec(e.strEvent), ...rest]).find(([m]) => m);
    if (!kind || !start || /T00:00/.test(e.strTimestamp) || start < Date.parse(event.start) - 36 * HOUR || start > Date.parse(event.end) + 12 * HOUR) return [];
    const [m, name, hours, flags] = kind;
    return [{ name: name(m), start: iso(start), end: iso(start + hours * HOUR), ...flags }];
  }).sort((a, b) => a.start.localeCompare(b.start));
  return out.some((s) => s.main) ? out : null;
}

/** Alle drei Stunden, nach einem Rennen ohne Ergebnis etwa stündlich */
export const wait = (events, now) => (events.some((e) => !e.top && !e.cancelled && now > Date.parse(e.end) - 11 * HOUR && now < Date.parse(e.end) + 24 * HOUR) ? 0.75 : 3) * HOUR;

export async function load(cfg, { previous, state, detail, now }) {
  const before = previous?.events ?? [];
  if (now - (state.at ?? 0) < wait(before, now)) return { events: before, rankings: previous?.rankings ?? [], details: new Map(), state };
  const year = new Date(now).getUTCFullYear();
  const title = (y) => `Motorrad-Weltmeisterschaft ${y}`;
  const texts = await pages([title(year), title(year - 1)]);
  const read = (y) => { const t = texts.get(title(y))?.text; return t ? parse(t, y) : { events: [], details: new Map(), rankings: [] }; };
  let result = read(year);
  const known = before.filter((e) => e.season === year).length;
  // Bis zum ersten Ergebnis steht die vergangene Saison noch da.
  if (!result.events.some((e) => e.top)) {
    const old = read(year - 1);
    result = { events: [...old.events, ...result.events], details: new Map([...old.details, ...result.details]), rankings: old.rankings };
  }
  const found = result.events.filter((e) => e.season === year).length;
  if (!result.events.length || found < known * 0.7) throw new Error(`nur ${found} statt ${known} Termine gelesen`);

  const details = new Map(), open = [];
  for (const [id, file] of result.details) {
    const old = await detail(id);
    const kept = { parts: file.parts.map((p) => { const o = old?.parts.find((x) => x.name === p.name); return o?.timed && names(o.rows) === names(p.rows) ? { ...o, rows: spell(o.rows, p.rows) } : p; }) };
    if (JSON.stringify(old) !== JSON.stringify(kept)) details.set(id, kept);
    const e = result.events.find((x) => x.id === id);
    // Zeiten, die nach zwei Wochen noch fehlen, kommen nicht mehr.
    if (kept.parts.some((p) => !p.timed) && (!old || now < Date.parse(e.end) + 336 * HOUR)) open.push({ e, kept });
  }
  for (const season of new Set(open.map((o) => o.e.season))) {
    const main = `${season} MotoGP World Championship`;
    const links = [...((await pages([main], { lang: 'en' })).get(main)?.text ?? '').matchAll(/\[\[(\d{4} [^\]|]+)\|Report\]\]/g)].map((m) => m[1]);
    const rounds = result.events.filter((e) => e.season === season);
    const wanted = open.filter((o) => o.e.season === season).map((o) => ({ ...o, link: links[rounds.indexOf(o.e)] })).filter((o) => o.link);
    const reports = wanted.length ? await pages(wanted.map((o) => o.link), { lang: 'en' }) : new Map();
    for (const { e, kept, link } of wanted) {
      const text = reports.get(link)?.text;
      if (text) { const file = refine(kept, report(text)); if (JSON.stringify(file) !== JSON.stringify(kept)) details.set(e.id, file); }
    }
  }

  const times = new Map(before.filter((e) => e.sessions).map((e) => [e.id, e.sessions]));
  const next = result.events.find((e) => !e.top && !e.cancelled && Date.parse(e.end) > now);
  // Beginnzeiten stehen erst kurz vor dem Wochenende fest.
  if (next && Date.parse(next.start) < now + 21 * 24 * HOUR) {
    const round = result.events.filter((e) => e.season === next.season).indexOf(next) + 1;
    const r = await get(`https://www.thesportsdb.com/api/v1/json/123/eventsround.php?id=4407&r=${round}&s=${next.season}`, { tries: 1 }).catch((e) => console.warn(`MotoGP, Zeiten: ${e.message}`));
    const list = program(r?.events ?? [], next);
    if (list) times.set(next.id, list);
  }
  const events = result.events.map((e) => { const s = times.get(e.id); return s ? { ...e, start: s[0].start, end: s.at(-1).end, sessions: s } : e; });
  return { events, rankings: result.rankings, details, state: { at: now } };
}
