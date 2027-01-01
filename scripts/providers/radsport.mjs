/**
 * Radsport aus Wikidata (CC0): alle Rennen der WorldTour der Männer und Frauen mit Etappen, Tagessiegern und Wertungen.
 * Weltmeisterschaften stehen in der deutschen Wikipedia (CC BY-SA 4.0).
 * Termine tragen die Nummer aus Wikidata als `id`, deshalb bleibt das Kalender-Abo auch bei neuem Namen heil.
 */
import { pages, sparql } from '../lib/wiki.mjs';
import { tables } from '../lib/wikitable.mjs';
import { date, people, results } from './wintersport.mjs';

const HOUR = 36e5;
const TOURS = { Männer: 'UCI WorldTour', Frauen: 'UCI Women’s WorldTour' };
/** Kurze oder geläufige Namen, wo Wikidata anders schreibt */
const NAMES = { 'Grand Prix Ouest France': 'Bretagne Classic', 'In Flanders Fields. From Middelkerke to Wevelgem': 'In Flanders Fields', 'E3 Harelbeke': 'E3 Saxo Classic' };
/** Startet für dieses Land, in Wikidata stehen mehrere */
const RIDERS = { 'Mathieu van der Poel': 'NL', 'Zoe Bäckstedt': 'GB', 'Robert Stannard': 'AU', 'Callum Thornley': 'GB' };
const LAND = { GB: 'Großbritannien', US: 'USA' };
/** Wertungen eines Etappenrennens, das Wichtigste zuerst */
const CLASSES = [['P2321', 'Gesamtwertung'], ['P3494', 'Punktewertung'], ['P4320', 'Bergwertung'], ['P4323', 'Nachwuchswertung'], ['P3497', 'Teamwertung']];

const KIND = { Flachetappe: 'flach', 'Hügelige Etappe': 'hügelig', 'Mittelschwere Etappe': 'mittelschwer', Hochgebirgsetappe: 'Hochgebirge' };

const pad = (n) => String(n).padStart(2, '0');
/** 266186 wird 73:56:26, 12:05 bleibt unter einer Stunde ohne Stunden */
export const clock = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return `${h ? `${h}:${pad(m)}` : m}:${pad(Math.round(s % 60))}`; };
const team = (s) => s.replace(/\/Saison \d{4}$/, '').replace(/^\d{4} /, '').replace(/ \d{4}$/, '');
export const title = (label) => {
  const s = label.replace(/^\d{4} /, '').replace(/ \((?:Frauen|\d{4})\)/g, '').replace(/ \d{4}\b/, '').trim();
  return NAMES[s] ?? s;
};
const regions = new Intl.DisplayNames('de', { type: 'region' });
const land = (code) => code && (LAND[code] ?? regions.of(code));

/** Zeilen einer Wertung. Mehrfach genannte Ränge aus doppelten Angaben fallen weg. */
export function rows(list) {
  const seen = new Set();
  // Wer mehrere Pässe hat, kommt mehrfach. Ohne eindeutiges Land bleibt es weg.
  const lands = Map.groupBy(list, (x) => x.who);
  const from = (who) => { const l = new Set(lands.get(who).map((x) => x.iso)); return RIDERS[who] ?? (l.size === 1 ? [...l][0] : undefined); };
  return list.filter((x) => x.who && !/^Q\d+$/.test(x.who)).sort((a, b) => a.rank - b.rank || (a.time ?? 0) - (b.time ?? 0)).filter((x) => !seen.has(x.who) && seen.add(x.who)).map((x) => ({
    pos: Number(x.rank), name: team(x.who), sub: land(from(x.who)),
    value: x.points ? `${Number(x.points).toLocaleString('de-DE')} P.` : Number(x.rank) === 1 && x.time ? clock(Number(x.time)) : x.gap === '0' ? (Number(x.rank) > 1 ? 'gl. Zeit' : undefined) : x.gap ? `+${clock(Number(x.gap))}` : undefined,
  }));
}

/** Aus den Antworten von Wikidata werden Termine, Ergebnisse und Wertungen. */
export function build({ races, stages, places }, now) {
  const details = new Map(), live = [];
  const at = new Map();
  for (const p of places) { const k = `${p.on}/${p.class}`; at.set(k, [...(at.get(k) ?? []), p]); }
  const list = (on, c) => rows(at.get(`${on}/${c}`) ?? []);
  const human = new Set(places.filter((p) => p.human).map((p) => p.who));
  const wins = { Männer: new Map(), Frauen: new Map() };
  const events = races.map((r) => {
    const first = (r.start ?? r.day).slice(0, 10), last = (r.end ?? r.day ?? r.start).slice(0, 10);
    const end = `${last}T21:00:00Z`;
    const own = stages.filter((s) => s.race === r.id && s.day).sort((a, b) => a.day.localeCompare(b.day) || a.n - b.n);
    const sessions = own.map((s) => {
      const way = s.from && s.to && s.from !== s.to ? `${s.from} – ${s.to}` : s.to ?? s.from;
      const kind = s.kind?.split('/').find((k) => k !== 'Etappe');
      const winner = list(s.id, 'P2417')[0];
      return { name: s.n === '0' ? 'Prolog' : `${s.n}. Etappe`, start: `${s.day.slice(0, 10)}T12:00:00Z`, end: `${s.day.slice(0, 10)}T21:00:00Z`, allDay: true, sub: [way, s.km && `${Number(s.km).toLocaleString('de-DE')} km`, KIND[kind] ?? kind].filter(Boolean).join(', ') || undefined, // Geschützte Leerzeichen, damit die App Mannschaften nicht auf das letzte Wort kürzt
        winner: winner?.pos !== 1 ? undefined : human.has(winner.name) ? winner.name : winner.name.replace(/^Team /, '').replaceAll(' ', '\u00a0') };
    });
    const parts = CLASSES.map(([c, name]) => ({ name: r.end ? name : 'Ergebnis', rows: list(r.id, c) })).filter((p) => p.rows.length > 2);
    const final = at.has(`${r.id}/P2321`) && parts[0]?.rows[0].pos === 1 && Date.parse(end) - 9 * HOUR < now;
    // Solange die Rundfahrt läuft, gilt der Stand nach der letzten Etappe.
    if (!final && own.length) {
      const stand = own.filter((s) => at.has(`${s.id}/P2321`)).at(-1);
      if (stand) {
        parts.splice(0, parts.length, ...CLASSES.map(([c, name]) => ({ name, rows: list(stand.id, c) })).filter((p) => p.rows.length > 2));
        if (parts[0]?.name === 'Gesamtwertung') live.push({ name: r.name, group: r.group, season: r.year, rows: parts[0].rows.map((x) => ({ rank: x.pos, name: x.name, sub: x.sub, points: 0, value: x.value })) });
      }
    }
    for (const s of [...own].reverse()) { const day = list(s.id, 'P2417'); if (day.length > 2) parts.push({ name: `${s.n}. Etappe`, rows: day }); }
    if (parts.length) details.set(r.id, { parts });
    // Siege zählen Etappen, Gesamtwertungen und Eintagesrennen der WorldTour. Mannschaftszeitfahren gehören dem Team.
    if (r.tour) {
      const count = (row) => { if (row?.pos === 1 && human.has(row.name)) { const m = wins[r.group]; const o = m.get(row.name) ?? { name: row.name, sub: row.sub, points: 0 }; o.points++; m.set(row.name, o); } };
      for (const s of own) count(list(s.id, 'P2417')[0]);
      if (final) count(parts[0].rows[0]);
    }
    return { id: r.id, season: r.year, name: r.name, what: r.group, group: r.group, start: `${first}T12:00:00Z`, end, cancelled: r.cancelled || undefined,
      sessions: sessions.length ? sessions : undefined, top: final ? parts[0].rows.slice(0, 3).map((x) => x.name) : undefined };
  });
  const rankings = live.map(({ group, ...r }) => ({ ...r, name: live.some((o) => o.name === r.name && o.group !== group) ? `${r.name} ${group}` : r.name, lead: true }));
  for (const group of ['Männer', 'Frauen']) {
    const all = [...wins[group].values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    if (all.length > 2) rankings.push({ name: `WorldTour-Siege ${group}`, season: Math.max(...events.filter((e) => e.top).map((e) => e.season)), lead: true, rows: all.slice(0, 30).map((r) => ({ rank: all.findIndex((o) => o.points === r.points) + 1, ...r })) });
  }
  return { events, details, rankings };
}

/** Rennen der Elite aus dem Artikel einer Weltmeisterschaft */
export function worlds(text, year) {
  const all = tables(text), events = [], details = new Map();
  const host = /Gastgeber'''\s*\n\|\s*(?:\{\{[^}]*Ziel=([^}|]+)|\[\[([^\]|]+))/.exec(text);
  for (const r of all.find((t) => t.heading === 'Zeitplan')?.rows.slice(1) ?? []) {
    const day = date(r[0].text, year), name = r[2].text.replace(/\u00a0/g, ' ');
    const m = /^(Einzelzeitfahren|Straßenrennen) (Männer|Frauen) Elite$|^(Mixed)/.exec(name);
    if (!day || !m) continue;
    const group = m[2] ?? 'Mixed', what = m[3] ? 'Mixed-Staffel' : `${m[1]} ${group}`;
    const id = `${year}-wm-${what.toLowerCase().replace('ä', 'ae').replace('ß', 'ss').replaceAll(' ', '-')}`;
    const table = all.find((t) => t.rows[0][0].text === 'Platz' && (m[3] ? /^Mixed/.test(t.heading) : t.path.includes(`${group} Elite`) && t.heading === m[1]));
    const raw = !table ? [] : m[3] ? table.rows.slice(1).filter((x) => /^\d+$/.test(x[0].text)).map((x) => ({ pos: Number(x[0].text), name: people(x[1])[0]?.name ?? x[1].text, sub: [x[2], x[3]].flatMap((c) => c?.text.split('\n') ?? []).join(', ') || undefined, value: x.at(-1).text.replace(/\s*(min|h)\.?$/, '') })) : results(table);
    const list = raw.map((x) => ({ ...x, value: x.value?.replace(/^\+ /, '+') }));
    const hm = /^(\d{1,2}):(\d{2})/.exec(r[1].text);
    const start = hm ? Date.parse(`${day}T${pad(hm[1])}:${hm[2]}:00+02:00`) : null;
    const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');
    const hours = m[1] === 'Straßenrennen' ? 6 : 3;
    if (list.length > 2) details.set(id, { parts: [{ name: 'Ergebnis', rows: list }] });
    events.push({ id, season: year, name: 'Weltmeisterschaft', what, group, place: host?.[1] ?? host?.[2], start: start ? iso(start) : `${day}T12:00:00Z`, end: start ? iso(start + hours * HOUR) : `${day}T21:00:00Z`,
      sessions: start ? [{ name: what, start: iso(start), end: iso(start + hours * HOUR), main: true }] : undefined, top: list.length > 2 ? list.slice(0, 3).map((x) => x.name) : undefined });
  }
  return { events, details };
}

const LABEL = 'SERVICE wikibase:label { bd:serviceParam wikibase:language "de,mul,en". }';
/** `extra`: Rennreihen außerhalb der WorldTour, etwa die Deutschland Tour */
async function query(years, extra, now) {
  const titles = Object.entries(TOURS).flatMap(([g, t]) => years.map((y) => `("${t} ${y}"@de "${g}" ${y})`)).join(' ');
  const raw = await sparql(`SELECT DISTINCT ?race ?raceLabel ?series ?seriesLabel ?de ?group ?year ?day ?start ?end WHERE {
    { VALUES (?title ?group ?year) { ${titles} } ?a schema:name ?title; schema:isPartOf <https://de.wikipedia.org/>; schema:about ?tour. ?race wdt:P361 ?tour. BIND(1 AS ?series) }
    ${extra.length ? `UNION { VALUES ?cup { ${extra.map((q) => `wd:${q}`).join(' ')} } ?race wdt:P31|wdt:P3450 ?cup; wdt:P580 ?s. BIND(YEAR(?s) AS ?year) FILTER(?year IN (${years.join(',')})) BIND("Männer" AS ?group) }` : ''}
    OPTIONAL { ?race wdt:P585 ?day } OPTIONAL { ?race wdt:P580 ?start } OPTIONAL { ?race wdt:P582 ?end }
    OPTIONAL { ?race rdfs:label ?de FILTER(LANG(?de) = "de") } ${LABEL} }`);
  const seen = new Set();
  const races = raw.filter((r) => (r.day || r.start) && !seen.has(r.race) && seen.add(r.race)).map((r) => ({ id: r.race, name: title(r.de ?? r.raceLabel), group: r.group, year: Number(r.year), tour: !!r.series, day: r.day, start: r.start, end: r.end }))
    .sort((a, b) => (a.start ?? a.day).localeCompare(b.start ?? b.day) || a.group.localeCompare(b.group));
  if (!races.length) return { races, stages: [], places: [] };
  const all = races.filter((r) => r.end).map((r) => `wd:${r.id}`).join(' ');
  const stages = (await sparql(`SELECT ?stage ?race ?n ?day (MIN(?k) AS ?km) (SAMPLE(?f) AS ?from) (SAMPLE(?t) AS ?to) (GROUP_CONCAT(DISTINCT ?kl; separator="/") AS ?kind) WHERE {
    VALUES ?race { ${all} } ?race wdt:P527 ?stage. ?stage wdt:P1545 ?n; wdt:P585 ?day.
    OPTIONAL { ?stage wdt:P3157 ?k } OPTIONAL { ?stage wdt:P1427/rdfs:label ?f FILTER(LANG(?f) = "de") } OPTIONAL { ?stage wdt:P1444/rdfs:label ?t FILTER(LANG(?t) = "de") }
    OPTIONAL { ?stage wdt:P31/rdfs:label ?kl FILTER(LANG(?kl) = "de") } } GROUP BY ?stage ?race ?n ?day`)).map(({ stage, ...s }) => ({ id: stage, ...s }));
  const begun = (x) => Date.parse(x.start ?? x.day) < now;
  const places = async (ids, classes) => (ids.length ? (await sparql(`SELECT DISTINCT ?on ?class ?rank ?who ?whoLabel ?iso ?human ?time ?gap ?points WHERE {
    VALUES ?on { ${ids.map((i) => `wd:${i}`).join(' ')} } VALUES (?class ?p ?v) { ${classes.map((c) => `("${c}" p:${c} ps:${c})`).join(' ')} }
    ?on ?p ?s. ?s ?v ?who; pq:P1352 ?rank. FILTER(?rank <= 10)
    OPTIONAL { ?s pq:P2781 ?time } OPTIONAL { ?s pq:P2911 ?gap } OPTIONAL { ?s pq:P1358 ?points }
    OPTIONAL { ?who wdt:P1532/wdt:P297 ?a } OPTIONAL { ?who wdt:P27/wdt:P297 ?b } BIND(COALESCE(?a, ?b) AS ?iso) OPTIONAL { ?who wdt:P31 wd:Q5. BIND(1 AS ?human) } ${LABEL} }`)).map(({ whoLabel, who, ...p }) => ({ ...p, who: whoLabel })) : []);
  const today = races.filter((r) => r.end && begun(r) && Date.parse(r.end) + 72 * HOUR > now).map((r) => r.id);
  return {
    races, stages,
    places: [
      ...await places(races.filter(begun).map((r) => r.id), CLASSES.map(([c]) => c)),
      ...await places(stages.filter(begun).map((s) => s.id), ['P2417']),
      ...await places(stages.filter((s) => begun(s) && today.includes(s.race)).map((s) => s.id), CLASSES.map(([c]) => c)),
    ],
  };
}

/** Alle sechs Stunden. Am Renntag ab Mittag, und bis das Ergebnis da ist, etwa stündlich. */
export function wait(events, now) {
  const open = events.some((e) => !e.cancelled && !e.top && (e.sessions?.length ? e.sessions : [e]).some((s) => !s.winner && now > Date.parse(s.start) + HOUR && now < Date.parse(s.end) + 24 * HOUR));
  return (open ? 0.75 : 6) * HOUR;
}

export async function load(cfg, { previous, state, detail, now }) {
  const before = previous?.events ?? [];
  if (now - (state.at ?? 0) < wait(before, now)) return { events: before, rankings: previous?.rankings ?? [], details: new Map(), state };
  const year = new Date(now).getUTCFullYear();
  // Bis zum ersten Ergebnis des Jahres steht die vergangene Saison noch da.
  let years = [year];
  let found = build(await query(years, cfg.extra ?? [], now), now);
  const count = found.events.length;
  if (!found.rankings.length) { years = [year - 1, year]; found = build(await query(years, cfg.extra ?? [], now), now); }
  const known = before.filter((e) => e.season === year && !e.name.startsWith('Weltm')).length;
  if (!found.events.length || count < known * 0.7) throw new Error(`nur ${count} statt ${known} Termine gelesen`);

  const texts = await pages(years.map((y) => `Straßenradsport-Weltmeisterschaften ${y}`)).catch((e) => { console.warn(`Radsport, WM: ${e.message}`); return new Map(); });
  for (const y of years) {
    const text = texts.get(`Straßenradsport-Weltmeisterschaften ${y}`)?.text;
    const wm = text ? worlds(text, y) : { events: before.filter((e) => e.season === y && e.id.includes('-wm-')), details: new Map() };
    found.events.push(...wm.events);
    for (const [id, file] of wm.details) found.details.set(id, file);
  }
  found.events.sort((a, b) => a.start.localeCompare(b.start));
  const details = new Map();
  for (const [id, file] of found.details) if (JSON.stringify(await detail(id)) !== JSON.stringify(file)) details.set(id, file);
  return { events: found.events, rankings: found.rankings, details, state: { at: now } };
}
