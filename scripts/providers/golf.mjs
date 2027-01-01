/**
 * Golf aus der englischen Wikipedia (CC BY-SA 4.0), die deutsche führt keine Saisonartikel: Kalender, Sieger, Ranglisten.
 * Zu Majors und der Players Championship gibt es eigene Artikel mit dem Leaderboard nach jeder Runde.
 */
import { landOf } from '../lib/country.mjs';
import { pages } from '../lib/wiki.mjs';
import { nation, plain, tables } from '../lib/wikitable.mjs';

const HOUR = 36e5, DAY = 24 * HOUR;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const noon = (t) => new Date(t).toISOString().slice(0, 10) + 'T12:00:00Z';
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const person = (s) => s.replace(/\s*\([^)]*\)/g, '').replace(/^(son|daughter) /, '').replace(/[\^*†‡#]+$/, '').trim();
/** Drei statt vier Tage. Wer montags endet, musste verlängern. */
const SHORT = /Ryder Cup|Solheim Cup|ShopRite|Arkansas|Grant Thornton|PNC/;
const PLACE = { California: 'Kalifornien', 'Dominican Republic': 'Dominikanische Republik', UAE: 'VAE', 'United Arab Emirates': 'VAE', 'South Carolina': 'South Carolina', Korea: 'Südkorea', 'Washington, D.C.': 'Washington' };
/** Bundesstaaten bleiben, Länder bekommen ihren deutschen Namen. Georgia ist hier immer der Bundesstaat. */
const place = (s) => PLACE[s] ?? (s === 'Georgia' ? s : landOf(s) ?? s);

/** Sieger einer Zelle: {{flagicon|USA}} [[Chris Gotterup]] (3), bei Teams mehrere Zeilen */
const winners = (cell) => (cell?.raw ?? '').split(/<br\s*\/?>|\band\b/i).map((r) => person(plain(r.replace(/\{\{efn[\s\S]*?\}\}(?!\})/g, '')))).filter((n) => /\p{L}{2}/u.test(n) && !/^(TBA|TBD)$/.test(n));

const col = (head, re) => head.findIndex((c) => re.test(c.text));
/** Kalender einer Saison. In der Quelle steht der letzte Tag, ohne Jahr. */
export function calendar(text, season) {
  const out = [], used = new Map();
  for (const t of tables(text)) {
    const head = t.rows[0] ?? [];
    const [d, n, where, purse, win, notes] = [/^Date/, /^Tournament/, /^(Location|Host country)/, /^Purse/, /^Winner/, /^Notes/].map((re) => col(head, re));
    if (!t.path.some((p) => /^Schedule/.test(p)) || d !== 0 || n < 0 || win < 0) continue;
    let last = null;
    const list = [];
    for (const r of t.rows.slice(1)) {
      const at = /^(?:([A-Z][a-z]{2})\w*\.? (\d{1,2})|(\d{1,2}) ([A-Z][a-z]{2}))/.exec(r[d].text);
      const month = at ? MONTHS.indexOf((at[1] ?? at[4]).toLowerCase()) : -1;
      if (month < 0 || !r[n]?.text) continue;
      list.push({ r, month, day: +(at[2] ?? at[3]) });
    }
    // Die European Tour beginnt im Herbst des Vorjahrs.
    const turn = list.findIndex((x, i) => i && x.month < list[i - 1].month - 6);
    for (const [i, { r, month, day }] of list.entries()) {
      const end = Date.UTC(turn > 0 && i < turn ? season - 1 : season, month, day, 12);
      if (last && end < last - 40 * DAY) continue;
      last = end;
      const name = r[n].text.replace(/\s*\n\s*/g, ' ').trim();
      const note = notes >= 0 ? r[notes]?.text ?? '' : '';
      const level = /Major champ/i.test(note) || (notes < 0 && /'''/.test(r[n].raw)) ? 'Major' : /Signature/i.test(note) ? 'Signature Event' : /Rolex Series/i.test(note) ? 'Rolex Series' : /playoff/i.test(note) ? 'Playoffs' : undefined;
      const off = /cancel/i.test(r[win].text);
      const top = off ? [] : winners(r[win]);
      const money = /^[\d,]{7,}$/.exec(r[purse]?.text.replace(/^(US)?\$/, '') ?? '')?.[0].replace(/,/g, '');
      const base = slug(name.replace(/^The /, ''));
      used.set(base, (used.get(base) ?? 0) + 1);
      const target = /\[\[(?:<!--.*?-->)?\s*([^\]|]*)/.exec(r[n].raw)?.[1].trim() ?? '';
      const plainName = name.replace(/^The /, '');
      const cup = /^(Ryder|Solheim|Presidents) Cup/.test(name);
      out.push({
        event: {
          id: `${season}-${base}${used.get(base) > 1 ? `-${used.get(base)}` : ''}`, season, name, place: where >= 0 ? place(r[where].text) || undefined : undefined, level,
          note: [level, money && `${(money / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio. $ Preisgeld`].filter(Boolean).join(', ') || undefined, big: level || cup || /Players Championship/.test(name) ? true : undefined,
          start: noon(end - (SHORT.test(name) ? 2 : new Date(end).getUTCDay() === 1 ? 4 : 3) * DAY), end: noon(end), cancelled: off || undefined,
          top: top.length ? [top.slice(0, 2).join(' und ')] : undefined,
        },
        articles: [...new Set([/^\d{4} /.test(target) ? target : null, ...(level === 'Major' || cup || /Players Championship/.test(name) ? [`${season} ${plainName}`, name === 'U.S. Open' ? `${season} U.S. Open (golf)` : null, ALIAS[plainName] && `${season} ${ALIAS[plainName]}`] : [])].filter(Boolean))],
      });
    }
  }
  return out.sort((a, b) => a.event.start.localeCompare(b.event.start));
}
/** Sponsoren stehen im Kalender, im Titel des Artikels nicht. */
const ALIAS = { "AIG Women's Open": "Women's British Open", "KPMG Women's PGA Championship": "Women's PGA Championship", 'Amundi Evian Championship': 'Evian Championship' };

const ROUND = [[/^Final\s+(round|leaderboard)/i, 'Endstand'], [/^Third\s+round/i, 'Nach Runde 3'], [/^Second\s+round/i, 'Nach Runde 2'], [/^First\s+round/i, 'Nach Runde 1']];
/** Leaderboards eines Artikels, das neueste zuerst */
export function boards(text) {
  const found = new Map();
  // Solange ein Turnier läuft, heißen Abschnitte ohne Inhalt schon so wie danach.
  for (const t of tables(text.replace(/rowspan=(\d+)(?=align)/g, 'rowspan=$1 '))) {
    const name = ROUND.find(([re]) => t.path.some((p) => re.test(p)))?.[1];
    const at = t.rows.findIndex((r) => r[0]?.text === 'Place' && r[1]?.text === 'Player');
    if (!name || at < 0 || !/^Score/.test(t.rows[at][2]?.text ?? '') || !/^To par/.test(t.rows[at][3]?.text ?? '')) continue;
    const list = found.get(name) ?? found.set(name, []).get(name);
    for (const r of t.rows.slice(at + 1)) {
      const who = person(plain(r[1]?.raw ?? '')), par = r[3]?.text.trim();
      if (!who || r[1] === r[0] || !/^([−+–-]?\d+|E)$/.test(par ?? '')) continue;
      const pos = /^T?(\d+)/.exec(r[0].text)?.[1];
      const cut = /^CUT/i.test(r[0].text), rounds = /^[\d-]+/.exec(r[2].text.replace(/–/g, '-'))?.[0].split('-').join(', ');
      if (list.some((x) => x.name === who)) continue;
      const code = nation(r[1].raw);
      list.push({ pos: pos ? Number(pos) : null, name: who, sub: [landOf(code), rounds].filter(Boolean).join(', ') || undefined, value: cut ? 'Cut' : /^W\/?D/i.test(r[0].text) ? 'Zurückgezogen' : /^DQ/i.test(r[0].text) ? 'Disqualifiziert' : pos ? (par === 'E' ? 'Par' : par.replace(/^[–-]/, '−')) : undefined });
    }
  }
  return ROUND.flatMap(([, name]) => (found.get(name)?.length > 2 ? [{ name, rows: found.get(name) }] : []));
}

/** Rangliste mit Platz, Name und Zahl. `points`: Überschrift der Zahl. */
export function ranking(table, points) {
  // Manche Überschrift steht in einer Vorlage, die als Text leer ist.
  const fits = (c) => points.test(c.text) || points.test(/^\{\{abbr\|([^|]*)/.exec(c.raw)?.[1] ?? '');
  const head = table.rows.find((r) => r.some(fits));
  const at = head ? head.findIndex(fits) : -1;
  if (at < 0) return [];
  return table.rows.flatMap((r) => {
    const rank = /^\d+$/.exec(r[0].text)?.[0], raw = r.slice(1, 4).map((c) => c.raw).join(' ');
    const sort = /\{\{sortname\|([^|}]*)\|([^|}]*)/.exec(raw);
    const title = sort ? `${sort[1]} ${sort[2]}` : /\[\[(?!(?:File|Datei):)([^\]|]*)/.exec(raw)?.[1];
    const code = nation(raw) ?? /\{\{([A-Z]{3})\}\}/.exec(raw)?.[1], value = Number(r[at]?.text.replace(/,/g, ''));
    return rank && title && value ? [{ rank: +rank, name: person(title), sub: landOf(code), points: value }] : [];
  });
}
const date = (text) => { const m = /(\d{1,2}) (\w+) (\d{4})/.exec(text ?? ''); const month = m ? MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) : -1; return month < 0 ? undefined : `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; };
const WORLD = {
  men: { page: 'List of male golfers who have been in the world top 10', under: /^Current top 10/, day: /points as of (\d{1,2} \w+ \d{4})/ },
  women: { page: "Women's World Golf Rankings", under: /^Current top ten/, day: /==Current top ten==\s*\{\{Updated\|(\d{1,2} \w+ \d{4})/ },
};
/** Wertungen der Saison: Preisgeld der PGA Tour, Race to Dubai */
const SEASON = [['Preisgeld ($)', /^Money list/, /^Prize money/], ['Race to Dubai', /standings$/, /^Total/]];
export function rankings(world, kind, seasons) {
  const w = WORLD[kind], out = [];
  const list = tables(world ?? '').filter((t) => w.under.test(t.heading)).map((t) => ranking(t, /^Points/)).find((r) => r.length > 4);
  const day = date(w.day.exec(world ?? '')?.[1]);
  if (list) out.push({ name: 'Weltrangliste', season: Number(day?.slice(0, 4)) || undefined, date: day, digits: 2, lead: true, rows: list });
  for (const [name, under, points] of SEASON) for (const [season, text] of [...seasons].reverse()) {
    const rows = tables(text).filter((t) => under.test(t.heading)).map((t) => ranking(t, points)).find((r) => r.length > 4);
    if (rows) { out.push({ name, season, rows }); break; }
  }
  return out;
}

export const wanted = (event, done, now) => !done && now > Date.parse(event.start) - DAY;

export async function load(cfg, { previous, state, detail, now }) {
  const live = previous?.events.some((e) => Date.parse(e.start) - DAY < now && now < Date.parse(e.end) + 1.5 * DAY);
  if (previous && state.rules === RULES && now - state.at < (live ? 2 : 6) * HOUR - 10 * 6e4) return { ...previous, details: new Map(), state };
  const year = new Date(now).getUTCFullYear(), month = new Date(now).getUTCMonth();
  const seasons = [year - 1, year, ...(month > 9 ? [year + 1] : [])];
  const title = (y) => `${y} ${cfg.article}`;
  const kind = cfg.article === 'LPGA Tour' ? 'women' : 'men';
  const done = { ...(state.rules === RULES && state.done) };
  const first = await pages([...seasons.map(title), WORLD[kind].page], { lang: 'en' });
  const texts = seasons.flatMap((y) => { const t = first.get(title(y))?.text; return t ? [[y, t]] : []; });
  const list = texts.flatMap(([y, t]) => calendar(t, y));
  if (list.length < (previous?.events.length ?? 0) * 0.8 || !list.some((x) => x.event.season === year)) throw new Error('Kalender nicht lesbar');

  const details = new Map();
  const need = list.filter((x) => x.articles.length && wanted(x.event, done[x.event.id], now));
  const found = need.length ? await pages(need.flatMap((x) => x.articles).slice(0, 50), { lang: 'en' }) : new Map();
  const known = new Map(previous?.events.map((e) => [e.id, e]) ?? []);
  for (const { event, articles } of list) {
    const text = articles.map((a) => found.get(a)?.text).find(Boolean);
    const parts = text ? boards(text) : [];
    if (parts.length) {
      const file = { parts };
      if (JSON.stringify(file) !== JSON.stringify(await detail(event.id))) details.set(event.id, file);
      if (parts[0].name === 'Endstand') event.top = parts[0].rows.slice(0, 3).map((r) => r.name);
    } else if (known.get(event.id)?.top && (!event.top || event.top[0] === known.get(event.id).top[0])) event.top = known.get(event.id).top;
    if (now > Date.parse(event.end) + 10 * DAY && need.some((x) => x.event === event)) done[event.id] = 1;
  }
  const ranks = rankings(first.get(WORLD[kind].page)?.text, kind, texts);
  return { events: list.map((x) => x.event), rankings: ranks.length ? ranks : previous?.rankings ?? [], details, state: { rules: RULES, at: now, done } };
}
const RULES = 1;
