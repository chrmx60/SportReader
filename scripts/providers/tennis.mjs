/**
 * Tennis aus der Wikipedia (CC BY-SA 4.0). Kalender, Sieger und Turnierbäume stehen in der deutschen, Ranglisten mit Punkten in der englischen.
 * Der Artikel eines Turniers entsteht erst kurz vor Beginn, bis dahin wird sein Name aus dem Kalender abgeleitet.
 */
import { draw, person, player } from '../lib/draw.mjs';
import { landOf } from '../lib/country.mjs';
import { pages } from '../lib/wiki.mjs';
import { nation, plain, tables } from '../lib/wikitable.mjs';

const HOUR = 36e5, DAY = 24 * HOUR;
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
/** Ohne Uhrzeit zählt nur der Tag. */
const noon = (t) => new Date(t).toISOString().slice(0, 10) + 'T12:00:00Z';

const slug = (s) => s.toLowerCase().replace(/ß/g, 'ss').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * Letzter Tag, solange der Artikel des Turniers ihn nicht nennt. An 2026 geprüft: Zweiwöchige enden am zweiten Sonntag,
 * das Turnier in Kanada am Donnerstag, wer mittwochs beginnt am Dienstag, alle anderen am Sonntag.
 */
function guessEnd(start, level, name) {
  const day = new Date(start).getUTCDay(), midweek = day > 1 && day < 5;
  const first = start + ((7 - day) % 7 || 7) * DAY;
  if (level === 'Grand Slam' || name === 'United Cup' || (level === '1000' && midweek)) return first + 7 * DAY;
  if (level === '1000' && !day && new Date(start).getUTCMonth() === 7) return start + 11 * DAY;
  return day === 3 && level !== 'Finals' ? start + 6 * DAY : first;
}
/** „4.3.2026 – 15.3.2026“, „13. – 19. April 2026“ oder „17. bis 31. Januar“ → letzter Tag */
export function lastDay(text, year) {
  const raw = /\|\s*Datum\s*=\s*([^\n]*)/.exec(text)?.[1];
  const m = raw && /(?:–|-|bis)\s*(\d{1,2})\.\s*(?:(\d{1,2})\.|(\p{L}+))\s*(\d{4})?/u.exec(plain(raw));
  const month = m && (m[2] ? +m[2] - 1 : MONTHS.indexOf(m[3].toLowerCase()));
  return m && month >= 0 ? Date.UTC(+(m[4] ?? year), month, +m[1], 12) : null;
}

const people = (raw) => raw.split(/<br\s*\/?>/i).map((r) => {
  if (/\[\[(Datei|File):/.test(r)) return null;
  const p = player(r);
  if (p && !/Mannschaft/.test(p.name)) return p.name;
  const code = nation(r);
  return code ? landOf(code) ?? null : null;
}).filter(Boolean);
/** „7:6<sup>5</sup>, 6:3“ → „7:6, 6:3“, der Stand im Tiebreak steht im Baum */
const result = (raw) => plain(raw.replace(/<sup>.*?<\/sup>/g, '').replace(/\[\[[^\]|]*\|(.*)\]\]/, '$1')).replace(/(\d)\.(\d)/g, '$1:$2').trim();
const KIND = ['Einzel', 'Doppel', 'Mixed'];

/** Kalender eines Jahres: Turniere mit Siegern und den möglichen Namen ihrer Artikel. */
export function calendar(text, season, side) {
  const out = [], used = new Map();
  for (const t of tables(text)) {
    if (!t.path.includes('Turnierplan') || !/^Turnier/.test(t.rows[0]?.find((c) => /^Turnier/.test(c.text))?.text ?? '')) continue;
    const at = t.rows[0].findIndex((c) => /^Turnier/.test(c.text));
    const by = new Map();
    for (const r of t.rows.slice(1)) if (r[at] && r[at] !== r[at - 1]) by.set(r[at], [...(by.get(r[at]) ?? []), r]);
    for (const [cell, rows] of by) {
      const d = /^(\d{1,2})\.\s*(\d{1,2})\./.exec(rows[0][at - 1].text);
      const lines = cell.text.split('\n').map((s) => s.trim());
      // Ohne Namen ist ein Turnier noch nicht vergeben.
      if (!d || lines.length < 2 || /^(ATP Tour|WTA) \d/.test(lines[0])) continue;
      const month = +d[2] - 1;
      const start = Date.UTC(month === 11 && MONTHS.indexOf(t.heading.toLowerCase()) === 0 ? season - 1 : season, month, +d[1], 12);
      const kind = lines.find((l) => /Grand Slam|\b(ATP|WTA)\b.*(\d{3}|Finals)/.test(l)) ?? '';
      const level = /Next Gen/.test(lines[0]) ? undefined : /Grand Slam/.test(kind) ? 'Grand Slam' : /Finals/.test(kind) || /\bFinals\b/.test(lines[0]) ? 'Finals' : /\b(1000|500|250)\b/.exec(kind)?.[1];
      // Mannschaften (Davis Cup, Laver Cup) gehören keiner Kategorie an.
      const surface = /(Hartplatz|Sand|Rasen|Teppich)( \(Halle\))?/.exec(cell.text)?.[0];
      const city = level ? lines[1].split(',')[0].trim() : lines[1].includes(',') ? lines[1].split(',').slice(0, -1).join(' und ').replace(/\s+/g, ' ') : '';
      const name = lines[0].replace(/^Roland Garros$/, 'French Open').replace(new RegExp(` ${season}\\b`), '');
      const finals = rows.map((r, i) => ({ name: KIND[i], a: people(r[at + 1]?.raw ?? ''), b: people(r[at + 2]?.raw ?? ''), score: result(r[at + 3]?.raw ?? '') })).filter((f) => f.a.length && f.a.length <= 2 && f.b.length <= 2);
      const single = finals.find((f) => f.name === 'Einzel');
      // Städte bleiben, Sponsoren im Namen wechseln.
      const base = slug(!level || level === 'Grand Slam' || !city ? name : level === 'Finals' ? 'finals' : city.replace(/ und .*/, ''));
      used.set(base, (used.get(base) ?? 0) + 1);
      const linked = rows.map((r) => /\[\[([^\]|#]*)/.exec(r[at + 3]?.raw ?? '')?.[1]).find((x) => x && x.includes(String(season)));
      out.push({
        event: {
          id: `${season}-${base}${used.get(base) > 1 ? `-${used.get(base)}` : ''}`, season, name, place: city || undefined, note: [level && /^\d/.test(level) ? `${side.tour} ${level}` : level, surface].filter(Boolean).join(', ') || undefined,
          level: level && /^\d/.test(level) ? `${side.tour} ${level}` : level, big: /Grand|Finals|1000/.test(level ?? '') || undefined,
          start: noon(start), end: noon(guessEnd(start, level, name)), top: single ? [single.a.join(' und '), single.b.join(' und ')].filter(Boolean) : undefined,
        },
        finals, linked, articles: !level ? [] : linked ? [linked] : level === 'Grand Slam' ? [`${name} ${season}/${side.slam}`] : [`${name} ${season}/${side.sub}`, `${name} ${season}`],
      });
    }
  }
  return out.sort((a, b) => a.event.start.localeCompare(b.event.start) || (b.event.big ? 1 : 0) - (a.event.big ? 1 : 0));
}

/** Ranglisten: „ATP rankings (singles)“, „Singles race rankings“, „ATP rankings (doubles)“ */
export function rankings(text, tour) {
  const out = [];
  const lists = [['Weltrangliste', `${tour} rankings`, /\(singles\)/i], ['Race', '', /^Singles race/i], ['Doppel', `${tour} rankings`, /\(doubles\)/i]];
  for (const [name, title, re] of lists) for (const t of tables(text)) {
    const head = t.rows[0]?.[0];
    if (!t.path[0]?.startsWith(tour) || !head?.text.startsWith(title) || !re.test(head.text)) continue;
    const d = /\{\{As of\|(\d{4})\|(\d{1,2})\|(\d{1,2})/i.exec(head.raw);
    let last;
    const rows = t.rows.slice(1).flatMap((r) => {
      const title = /\[\[([^\]|]*)/.exec(r[1]?.raw ?? '')?.[1], points = Number((r[2]?.text ?? '').replace(/[^\d]/g, ''));
      const code = /\|([A-Z]{3})\}\}/.exec(r[1]?.raw ?? '')?.[1], rank = r[0].text === '=' ? last : parseInt(r[0].text, 10);
      last = rank;
      return title && points && rank ? [{ rank, title, name: person(title), sub: landOf(code), points }] : [];
    });
    if (rows.length > 4) { out.push({ name, season: d ? Number(d[1]) : undefined, date: d ? `${d[1]}-${d[2].padStart(2, '0')}-${d[3].padStart(2, '0')}` : undefined, lead: name === 'Weltrangliste' || undefined, rows }); break; }
  }
  return out;
}

/** Turnier, dessen Baum sich gerade ändert oder noch fehlt */
export const wanted = (event, state, now) => {
  const start = Date.parse(event.start) - 4 * DAY, end = Date.parse(event.end);
  if (now < start || state === 'fertig') return false;
  return now < end + 21 * DAY || !state;
};

export async function load(cfg, { previous, state, detail, now }) {
  const side = cfg.side;
  const running = previous?.events.some((e) => e.level && Date.parse(e.start) - DAY < now && now < Date.parse(e.end) + 1.5 * DAY);
  // Zehn Minuten Spielraum, der Datenlauf kommt nicht auf die Minute.
  if (previous && state.rules === RULES && !state.more && now - state.at < (running ? 2 : 6) * HOUR - 10 * 6e4) return { ...previous, details: new Map(), state };
  const year = new Date(now).getUTCFullYear(), month = new Date(now).getUTCMonth();
  const seasons = [year - 1, year, ...(month > 9 ? [year + 1] : [])];
  const title = (y) => `${side.tour} Tour ${y}`;
  const old = state.rules === RULES ? state.trees ?? {} : {};
  const known = new Map(previous?.events.map((e) => [e.id, e]) ?? []);

  const main = await pages(seasons.map(title));
  const list = seasons.flatMap((y) => { const p = main.get(title(y)); return p?.text ? calendar(p.text, y, side) : []; });
  if (list.length < (previous?.events.length ?? 0) * 0.8 || !list.some((x) => x.event.season === year)) throw new Error('Kalender nicht lesbar');

  // Der Artikel heißt meist wie im Vorjahr. Steht er schon im Kalender, zählt nur der.
  for (const x of list) {
    const past = list.find((y) => y.event.id === `${x.event.season - 1}${x.event.id.slice(4)}`)?.linked;
    if (past && !x.linked && x.articles.length) x.articles = [...new Set([past.replace(String(x.event.season - 1), String(x.event.season)), ...x.articles])];
  }

  const trees = {}, details = new Map();
  for (const x of list) if (old[x.event.id]) trees[x.event.id] = old[x.event.id];
  const need = list.filter((x) => x.articles.length && wanted(x.event, old[x.event.id], now)).sort((a, b) => b.event.start.localeCompare(a.event.start));
  // Höchstens 50 Titel, das ist ein Abruf.
  const pick = [];
  for (const x of need) if (pick.reduce((n, y) => n + y.articles.length, x.articles.length) <= 50) pick.push(x);
  const found = pick.length ? await pages(pick.flatMap((x) => x.articles)) : new Map();
  for (const x of list) {
    const { event, finals } = x;
    const before = known.get(event.id);
    const page = x.articles.map((a) => found.get(a)?.text).find((t) => t && /\{\{\s*Turnierplan\d/.test(t));
    const end = page && lastDay(page, event.season);
    if (end && end >= Date.parse(event.start) && end < Date.parse(event.start) + 22 * DAY) event.end = noon(end);
    else if (before?.start === event.start) event.end = before.end;
    const file = (await detail(event.id)) ?? undefined;
    let tree = page ? draw(page) : null;
    let final = tree?.rounds.at(-1).matches[0];
    const won = final?.win != null && tree.players[final.p[final.win]].name;
    if (won && event.top && won !== event.top[0]) { console.warn(`${event.id}: Turnierbaum passt nicht zum Sieger`); tree = final = null; }
    const others = finals.filter((f) => f.name !== 'Einzel' || !(tree ?? file?.draw));
    const next = { parts: [], finals: others.length ? others : undefined, draw: tree ?? file?.draw };
    if (pick.includes(x)) trees[event.id] = final?.win != null && Date.parse(event.end) + 2 * DAY < now ? 'fertig' : 'offen';
    if ((next.draw || next.finals) && JSON.stringify(next) !== JSON.stringify(file)) details.set(event.id, next);
    // Das Finale steht manchmal früher im Turnierbaum als im Kalender.
    if (!event.top && final?.win != null) event.top = [final.win, 1 - final.win].map((i) => tree.players[final.p[i]].name);
    else if (!event.top && before?.top) event.top = before.top;
  }

  const ranks = await ranking(side, previous, state).catch((e) => { console.warn(`${cfg.key}: ${e.message}`); return null; });
  const events = list.map((x) => x.event).sort((a, b) => a.start.localeCompare(b.start));
  return { events, rankings: ranks?.list ?? previous?.rankings ?? [], details, state: { rules: RULES, at: now, trees, more: pick.length < need.length || undefined, names: ranks?.names ?? state.names } };
}
const RULES = 1; // hochzählen, wenn sich die Auswertung der Turnierbäume ändert

const PAGE = 'Current tennis rankings';
async function ranking(side, previous, state) {
  const text = (await pages([PAGE], { lang: 'en' })).get(PAGE)?.text;
  const list = text ? rankings(text, side.tour) : [];
  if (!list.length) throw new Error('Rangliste nicht lesbar');
  // Namen in deutscher Schreibweise, wie im Kalender
  const names = { ...state.names };
  const missing = [...new Set(list.flatMap((l) => l.rows.map((r) => r.title)))].filter((t) => !(t in names));
  if (missing.length) for (const [t, p] of await pages(missing, { lang: 'en', text: false, other: 'de' })) names[t] = p.other ? person(p.other) : null;
  for (const l of list) for (const r of l.rows) { r.name = names[r.title] ?? r.name; delete r.title; }
  return { list, names };
}
