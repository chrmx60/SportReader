/**
 * Skispringen, Ski alpin und Biathlon aus der Wikipedia (CC BY-SA 4.0): Kalender, Ergebnisse und Weltcupstände.
 * Die deutsche liefert das Gerüst, die englische Punkte je Rennen (Ski alpin) und Stände (Skispringen).
 * Mehrere Tabellen führen denselben Stand. Es gilt die neueste, bei Gleichstand die längste.
 * Eine lange Ergebnisliste zählt für ein Rennen nur, wenn ihr Podest mit dem im Kalender übereinstimmt.
 */
import { surname } from '../../src/lib/format.ts';
import { countryOf } from '../lib/country.mjs';
import { pages } from '../lib/wiki.mjs';
import { nation, plain, tables } from '../lib/wikitable.mjs';

const HOUR = 36e5;
const RULES = 2; // hochzählen, wenn mehr gelesen wird als bisher: Dann lädt der nächste Lauf sofort neu
/** Kurze Namen, wo der amtliche zu lang ist oder fehlt */
const LAND = { AND: 'Andorra', BIH: 'Bosnien-Herzegowina', GBR: 'Großbritannien', MCO: 'Monaco', MDA: 'Moldau', MON: 'Monaco', USA: 'USA' };
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];

const pad = (n) => String(n).padStart(2, '0');
const country = (raw) => { const c = nation(raw); return c && (LAND[c] ?? countryOf(c)?.name ?? c); };
const person = (s) => s.replace(/ \([^)]*\)$/, '').replace(/\u00a0/g, ' ').trim();
const slug = (s) => s.toLowerCase().replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[^a-z0-9 -]/g, '').trim().replace(/[ -]+/g, '-');
const number = (s) => { const m = /^\d+(?:[.,]\d+)?/.exec(s.replace(/\s/g, '')); return m ? Number(m[0].replace(',', '.')) : null; };
const both = (s) => /damen|frauen|women/i.test(s) ? 'Frauen' : /herren|männer|\bmen/i.test(s) ? 'Männer' : 'Mixed';

/** 21.11.2026, 26. November 2026 (Do.) oder, mit Jahr aus der Saison, Mi, 10. Februar */
export function date(text, season) {
  const a = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text);
  if (a) return `${a[3]}-${pad(a[2])}-${pad(a[1])}`;
  const b = /(\d{1,2})\.\s*([A-Za-zä]+)(?:\s+(\d{4}))?/.exec(text);
  const month = b ? MONTHS.indexOf(b[2].toLowerCase()) + 1 : 0;
  return month ? `${b[3] ?? (month > 6 ? season : season + 1)}-${pad(month)}-${pad(b[1])}` : null;
}
/** Uhrzeit in Mitteleuropa, von Oktober bis März ohne Sommerzeit */
const utc = (day, hm) => new Date(`${day}T${hm}:00+01:00`).toISOString().replace('.000Z', 'Z');

const timed = (day, hm, name, hours) => { const start = utc(day, hm); return [{ name, start, end: new Date(Date.parse(start) + hours * HOUR).toISOString().replace('.000Z', 'Z'), main: true }]; };

/** Wer in einer Zelle steht: eine Person, mehrere bei Gleichstand oder eine Mannschaft. */
export function people(cell) {
  const raw = cell?.raw ?? '';
  const team = /\{\{(?:Staffel|Relay)\|/i.test(raw);
  const members = () => [...raw.matchAll(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g)].map((m) => person(m[1]));
  if (team) return country(raw) ? [{ name: country(raw), sub: members().join(', ') || undefined }] : [];
  return raw.split(/<br\s*\/?>/i).map((r) => ({ name: person(plain(r)), sub: country(r) })).map((p) => (p.name ? p : { name: p.sub, sub: undefined })).filter((p) => p.name && /\p{L}/u.test(p.name));
}
/** Podest als Ergebniszeilen. Zwei Zweite heißen: kein Dritter. */
export function podium(cells) {
  const out = [];
  for (const cell of cells) {
    const list = people(cell);
    if (!list.length || out.some((r) => list.some((p) => p.name === r.name))) continue;
    const pos = out.length + 1;
    out.push(...list.map((p) => ({ pos, ...p })));
  }
  return out;
}
const key = (name) => slug(name).split('-').at(-1);
const head = (rows) => rows.filter((r) => r.pos && r.pos <= 3).map((r) => `${r.pos}${key(r.name)}`).sort().join();

/** Ergebnisse aus Übersichten, in denen jede Spalte ein Rennen und jede Zeile eine Person oder Mannschaft ist. */
export function columns(table, { points = false } = {}) {
  const width = Math.max(...table.rows.map((r) => r.length));
  const out = [];
  for (let x = 2; x < width - 1; x++) {
    const rows = [];
    for (const r of table.rows) {
      const [first, ...names] = (r[x]?.text ?? '').split('\n');
      const who = people(r[1])[0];
      if (!who || r[1].head || r[1] === r[0]) continue;
      const pos = /^\d+$/.test(first.trim()) ? Number(first) : null;
      const value = pos ? undefined : /^(DNF|n\.? ?i\.? ?Z)/i.test(first) ? 'Ausgefallen' : /^(DSQ|DQ)/i.test(first) ? 'Disqualifiziert' : null;
      if (value !== null) rows.push({ pos, name: who.name, sub: names.map(person).filter(Boolean).join(', ') || who.sub, value });
    }
    if (points) {
      const list = rows.filter((r) => r.pos).sort((a, b) => b.pos - a.pos);
      const at = list.map((r) => list.findIndex((o) => o.pos === r.pos) + 1);
      list.forEach((r, i) => { r.pos = at[i]; });
    }
    rows.sort((a, b) => (a.pos ?? 999) - (b.pos ?? 999));
    if (rows.filter((r) => r.pos).length > 3) out.push(rows);
  }
  return out;
}

const at = (head, re) => head.findIndex((c) => re.test(c.text));
/** Ergebnistabelle eines Rennens mit Platz, Name und Zeit oder Punkten */
export function results(table) {
  const [top, ...rest] = table.rows;
  if (!top || at(top, /^(Platz|Rang)$/) !== 0) return [];
  const name = at(top, /^(Name|Sportler|Athlet)/), land = at(top, /^(Land|Team|Nation)$/);
  const value = [/^Gesamtzeit/, /^Zeit/, /^Punkte/].map((re) => at(top, re)).find((i) => i >= 0) ?? -1;
  const extra = at(top, /^Schieß/), first = at(top, /^Weite 1/);
  if (name < 0 || (value < 0 && land < 0)) return [];
  return rest.flatMap((r) => {
    const pos = number(r[0].text);
    const list = r[name].text.split('\n').map(person).filter((s) => /\p{L}/u.test(s));
    if (!pos || !list.length) return [];
    const from = country(r[name].raw) ?? (land >= 0 ? country(r[land].raw) : undefined);
    const team = list.length > 1;
    const jumps = first >= 0 ? [first, first + 1].map((i) => /[\d,]+/.exec(r[i]?.text ?? '')?.[0]).filter(Boolean) : [];
    const faults = extra >= 0 && /^[\d+]+$/.test(r[extra].text) ? r[extra].text.split('+').reduce((a, b) => a + Number(b), 0) : null;
    const notes = [from, jumps.length ? `${jumps.join(' und ')} m` : null, faults === null ? null : `${faults} Schießfehler`].filter(Boolean);
    return [{ pos, name: team && from ? from : list.join(' und '), sub: (team && from ? list : notes).join(', ') || undefined, value: r[value]?.text.replace(/\s*(min|s|h)\.?$/, '').replace(/\s*\(.*$/, '').trim() || undefined }];
  });
}

/** Stand einer Wertung. Ohne Namen zählt das Land. */
export function standings(table, { points = -1 } = {}) {
  const out = [];
  let last = null;
  for (const r of table.rows) {
    const who = people(r[1])[0];
    const sum = number((points < 0 ? r.at(-1) : r[points])?.text ?? '');
    if (!who || r[1].head || r[1] === r[0] || !sum) continue;
    const rank = number(r[0].text);
    out.push({ rank: (last = rank ?? last ?? 1), ...who, points: sum });
  }
  out.sort((a, b) => b.points - a.points);
  out.forEach((r, i) => { r.rank = i && out[i - 1].points === r.points ? out[i - 1].rank : i + 1; });
  return out;
}
const weight = (rows) => rows.slice(0, 10).reduce((n, r) => n + r.points, 0);
/** Der Stand mit den meisten Punkten an der Spitze ist der neueste. */
export const newest = (lists) => lists.filter((l) => l.length).sort((a, b) => weight(b) - weight(a) || b.length - a.length)[0] ?? [];

const under = (list, ...path) => list.filter((t) => path.every((p) => t.path.some((h) => (p instanceof RegExp ? p.test(h) : h === p))));
/** Mehrteilige Listen, etwa Plätze 1 bis 15 und 16 bis 30 nebeneinander */
const joined = (list) => list.map((t, i) => [t, list[i + 1]]).flatMap(([a, b]) => {
  const x = results(a), y = b ? results(b) : [];
  return x.length ? [x, ...(y.length && y[0].pos > x.at(-1).pos - 1 && x[0].pos === 1 ? [[...x, ...y]] : [])] : [];
});

const event = (day, name, what, group, over = {}) => ({ day, name, what, group, ...over });
const off = (cells) => cells.some((c) => /abgesagt|gestrichen/i.test(c?.text ?? ''));

/** Ort der Weltmeisterschaft, wie ihn der Weltcup-Artikel nennt */
const host = (text, season) => new RegExp(`weltmeisterschaften ${season + 1}[^\\]]*\\]\\]\\s+i[nm]\\s+(?:\\S+\\s+)?\\[\\[(?:[^\\]|]*\\|)?([^\\]|]+)`, 'i').exec(text)?.[1];

/* ---------- Skispringen ---------- */
/** Plätze je Springen und Gesamtstand der Männer aus dem polnischen Artikel */
export function polish(list) {
  const name = (raw) => { const m = /\{\{sortname\|([^|}]+)\|([^|}]+)/.exec(raw); return m ? `${m[1]} ${m[2]}` : person(plain(raw)); };
  const grid = list.find((t) => t.path.includes('Statystyki indywidualne') && t.rows.length > 40);
  const head = grid?.rows.findIndex((r) => /Zawodnik/.test(r[0]?.text)) ?? -1;
  const races = (grid?.rows[head] ?? []).slice(1).map(() => []);
  let from;
  for (const r of head < 0 ? [] : grid.rows.slice(head + 1)) {
    const flag = /\{\{reprezentacja\|([A-Z]{3})/.exec(r[0].raw)?.[1];
    if (flag) { from = LAND[flag] ?? countryOf(flag)?.name; continue; }
    races.forEach((rows, i) => { const pos = /^\d+$/.test(r[i + 1]?.text ?? '') ? Number(r[i + 1].text) : null; if (pos) rows.push({ pos, name: name(r[0].raw), sub: from, value: undefined }); });
  }
  const table = list.find((t) => t.path.includes('Klasyfikacja indywidualna') && t.rows.length > 10);
  const total = (table?.rows ?? []).map((r) => ({ name: name(r[1]?.raw ?? ''), sub: country((r[2]?.raw ?? '').replace('flaga|', '')), points: number(r.at(-1).text) })).filter((r) => r.points && r.name);
  total.forEach((r, i) => { r.rank = i && total[i - 1].points === r.points ? total[i - 1].rank : i + 1; });
  return { lists: races.filter((r) => r.length > 3).map((r) => r.sort((a, b) => a.pos - b.pos)), total };
}

const jumping = {
  titles: (y) => ({ de: [`Skisprung-Weltcup ${y}`, `Vierschanzentournee ${y}`, `Nordische Skiweltmeisterschaften ${Number(y.slice(0, 4)) + 1}`], en: [`${y.slice(0, 4)}–${y.slice(5)} FIS Ski Jumping World Cup`], pl: [`Puchar Świata w skokach narciarskich ${y.slice(0, 4)}/${Number(y.slice(0, 4)) + 1}`] }),
  read([cup, tour, worlds, en, pl = []], season) {
    const events = [];
    for (const t of cup.filter((x) => /^(Datum)$/.test(x.rows[0]?.[0]?.text))) {
      const group = t.path.includes('Männer') ? 'Männer' : t.path.includes('Frauen') ? 'Frauen' : t.path.includes('Mixed') ? 'Mixed' : null;
      if (!group) continue;
      for (const r of t.rows.slice(1)) {
        const day = /^\d/.test(r[0].text) && date(r[0].text, season);
        if (!day || r[0] === r[1]) continue;
        const kind = r[3].text;
        const what = `${/team/i.test(kind) || group === 'Mixed' ? 'Team' : /skiflieg/i.test(kind) ? 'Skifliegen' : 'Einzel'} ${group}`;
        events.push(event(day, r[1].text, what, group, { place: r[2].text.replace(/ \([^)]*\)/, '').replace(/HS(\d)/, 'HS $1'), cancelled: off(r.slice(3, 7)), rows: podium(r.slice(4, 7)) }));
      }
    }
    // Der genaue Plan der WM steht oft erst kurz vorher da. Bis dahin reicht der Zeitraum aus dem Weltcupkalender.
    const plan = worlds.flatMap((t) => t.rows).filter((r) => r[3]?.text === 'Skispringen' && r[2] !== r[3] && /^(Männer|Frauen|Mixed)$/.test(r[4]?.text));
    const span = cup.flatMap((t) => t.rows).map((r) => /(\d+\.\s*[A-Za-zä]+) bis (\d+\.\s*[A-Za-zä]+ \d{4}) – Nordische Skiweltmeisterschaften?.* in (.+)/.exec(r[0]?.text ?? '')).find(Boolean);
    for (const r of plan) {
      const day = date(r[1].text, season), group = r[4].text;
      const [, kind, hill = ''] = /^(\S+)\s*(.*)$/.exec(r[5].text) ?? [];
      if (!day || !kind) continue;
      const team = /team/i.test(kind);
      const hm = /^(\d{1,2}):(\d{2})/.exec(r[2].text);
      const rows = worlds.filter((t) => t.path.includes('Skispringen') && t.path.includes(group) && (group === 'Mixed' || t.heading === (team ? 'Team' : hill))).map(results).find((x) => x.length > 2) ?? [];
      events.push(event(day, 'Weltmeisterschaft', team ? `Team ${group}` : `${hill || kind} ${group}`, group, { place: span?.[3], rows, sessions: hm ? timed(day, `${pad(hm[1])}:${hm[2]}`, team ? `Team ${group}` : `${hill || kind} ${group}`, 2) : undefined }));
    }
    if (!plan.length && span) events.push(event(date(span[1], season), 'Weltmeisterschaft', undefined, undefined, { place: span[3], until: date(span[2], season) }));
    const lists = { Männer: [], Frauen: [], Mixed: [] };
    for (const g of ['Männer', 'Frauen']) {
      lists[g].push(...under(cup, g, 'Einzelergebnisse').flatMap((t) => columns(t)), ...joined(under(tour, g, 'Austragungsorte')));
    }
    // Alle Plätze der Männer führt nur die polnische Wikipedia, nach Ländern geordnet.
    const men = polish(pl);
    lists.Männer.push(...men.lists);
    const rank = (g, path, ...more) => newest([...under(en, g === 'Männer' ? /^Men's Individual/ : /^Women's Individual/, path).map((t) => standings(t)), ...more]);
    const nations = (g) => { const parts = under(cup, g, 'Wertungen').map((t) => standings(t)); return newest([parts.flat().sort((a, b) => b.points - a.points).map((r, i) => ({ ...r, rank: i + 1 })), rank(g, 'Nations Cup')]); };
    const sexes = ['Männer', 'Frauen'];
    return {
      events, lists,
      rankings: [
        ...sexes.map((g) => ({ name: `Gesamtweltcup ${g}`, lead: true, rows: rank(g, 'Overall', ...under(cup, g, 'Einzelergebnisse').map((t) => standings(t)), ...(g === 'Männer' ? [men.total] : [])) })),
        ...sexes.map((g) => ({ name: `Vierschanzentournee ${g}`, rows: rank(g, 'Four Hills Tournament', ...under(tour, g).filter((t) => t.rows[0].length === 3 && !t.path.some((h) => /Gesamtweltcup/.test(h))).map((t) => standings(t))) })),
        ...sexes.map((g) => ({ name: `Skifliegen ${g}`, rows: rank(g, 'Ski flying') })),
        ...sexes.map((g) => ({ name: `Nationen ${g}`, rows: nations(g) })),
      ],
    };
  },
};

/* ---------- Ski alpin ---------- */
const DISCIPLINES = { Abfahrt: 'downhill', 'Super-G': 'super-G', Riesenslalom: 'giant slalom', Slalom: 'slalom' };
const alpine = {
  titles: (y) => ({
    de: [`Alpiner Skiweltcup ${y}`, `Alpine Skiweltmeisterschaften ${Number(y.slice(0, 4)) + 1}`],
    en: ["Men's", "Women's"].flatMap((s) => Object.values(DISCIPLINES).map((d) => `${Number(y.slice(0, 4)) + 1} Alpine Skiing World Cup – ${s} ${d}`)),
  }),
  read([cup, worlds, ...grids], season, text) {
    const events = [];
    const lists = { Männer: [], Frauen: [], Mixed: [] };
    const rankings = [];
    const sums = {};
    ['Männer', 'Frauen'].forEach((g, s) => Object.keys(DISCIPLINES).forEach((d, i) => {
      for (const t of under(cup, `Podestplatzierungen ${g}`, d)) for (const r of t.rows.slice(1)) {
        const day = date(r[0].text, season);
        if (day) events.push(event(day, r[1].text.replace(/ \([A-Z]{3}\)$/, ''), `${d} ${g}`, g, { cancelled: off(r.slice(2, 5)), rows: off(r.slice(2, 5)) ? [] : podium(r.slice(2, 5)) }));
      }
      const grid = under(grids[s * 4 + i], 'Standings').filter((t) => t.rows.length > 5);
      lists[g].push(...grid.flatMap((t) => columns(t, { points: true })));
      const long = newest(grid.map((t) => standings(t)));
      for (const r of long) { const sum = (sums[g] ??= new Map()).get(r.name) ?? { ...r, points: 0 }; sum.points += r.points; sums[g].set(r.name, sum); }
      const short = cup.filter((t) => t.heading === d && t.caption === g).map((t) => standings(t));
      rankings.push({ name: `${d} ${g}`, rows: newest([long, ...short]) });
    }));
    const overall = ['Männer', 'Frauen'].map((g) => {
      const all = [...(sums[g]?.values() ?? [])].sort((a, b) => b.points - a.points);
      all.forEach((r, i) => { r.rank = i && all[i - 1].points === r.points ? all[i - 1].rank : i + 1; });
      return { name: `Gesamtweltcup ${g}`, lead: true, rows: newest([all, ...cup.filter((t) => t.heading === 'Gesamt' && t.caption === g).map((t) => standings(t))]) };
    });
    const nations = cup.filter((t) => t.heading === 'Nationencup' && /^(Gesamtwertung|Männer|Frauen)$/.test(t.caption ?? '')).map((t) => ({ name: t.caption === 'Gesamtwertung' ? 'Nationen' : `Nationen ${t.caption}`, rows: standings(t) }));

    const plan = worlds.find((t) => t.heading === 'Programm');
    for (const r of plan?.rows.slice(1) ?? []) {
      const day = date(r[1].text, season);
      const list = r[2] === r[3] ? [['Mixed', r[2].text]] : [['Männer', r[2].text], ['Frauen', r[3].text]];
      for (const [g, name] of list) if (day && name && !/reserve|training/i.test(name)) {
        const what = g === 'Mixed' ? 'Mannschaft' : `${name} ${g}`;
        const rows = worlds.filter((t) => (g === 'Mixed' ? t.path.includes('Mannschaftswettbewerb') : t.path.some((h) => both(h) === g) && slug(t.heading) === slug(name))).map(results).find((x) => x.length > 2) ?? [];
        events.push(event(day, 'Weltmeisterschaft', what, g, { place: host(text, season), rows }));
      }
    }
    return { events, lists, rankings: [...overall, ...rankings, ...nations] };
  },
};

/* ---------- Biathlon ---------- */
const race = (text) => text.replace(/&thinsp;|&nbsp;/g, ' ').split('\n')[0].replace(/\s*\(.*$/, '').trim();
const biathlon = {
  titles: (y) => ({ de: [`Biathlon-Weltcup ${y}`, `Biathlon-Weltmeisterschaften ${Number(y.slice(0, 4)) + 1}`] }),
  read([cup, worlds], season, text) {
    const events = [];
    const lists = { Männer: [], Frauen: [], Mixed: [] };
    // Der Ort steht nicht in der Tabelle, sondern im Titel der Vorlage davor.
    const places = [...text.matchAll(/\{\{Wettkampfergebnis\|Titel=(.*)/g)].map((m) => plain(/Weltcup(?:\]\])?\s+(?:in|auf)(?:\s+de[rm])?\s+(\{\{[^{}]*\}\})/.exec(m[1])?.[1] ?? '').replace(/ na Moravě$/, ''));
    const plans = cup.filter((t) => t.heading === 'Resultate und Kalender');
    plans.forEach((t, i) => {
      const group = t.path.find((h) => /^(Männer|Frauen|Mixed)$/.test(h));
      if (!group || places.length !== plans.length || !places[i]) return;
      for (const r of t.rows) {
        const day = date(r[0].text, season);
        if (day) events.push(event(day, places[i], group === 'Mixed' ? race(r[1].text) : `${race(r[1].text)} ${group}`, group, { cancelled: off(r.slice(1, 5)), rows: off(r.slice(1, 5)) ? [] : podium(r.slice(2, 5)) }));
      }
    });
    for (const g of ['Männer', 'Frauen', 'Mixed']) lists[g].push(...under(cup, g, /^Ergebnisse /).filter((t) => t.rows.length > 9).flatMap((t) => columns(t)));

    // Mehrere Stände liegen nebeneinander in einer Tabelle, die danach kommt und ihre Namen nennt.
    const rankings = [];
    let waiting = [];
    for (const t of cup.filter((x) => /^Weltcup(wertung|st[aä]nd)/.test(x.heading))) {
      if (t.rows[0]?.[0]?.text === 'Rang') { waiting.push(standings(t, { points: 2 })); continue; }
      const names = t.rows[0].map((c) => c.text);
      const mixed = t.path.some((h) => /Mixed/.test(h));
      if (waiting.length === names.length) names.forEach((n, i) => {
        const g = t.path.map(both).find((x) => x !== 'Mixed');
        if (!mixed && /^U23/.test(n)) return;
        rankings.push({ name: mixed ? 'Mixed-Staffel' : `${n.replace(/^(?!Gesamt)(.*)weltcup$/, '$1').replace(/^Verfolgungs$/, 'Verfolgung').replace('Nationenwertung', 'Nationen')} ${g}`, lead: /^Gesamt/.test(n), rows: waiting[i] });
      });
      waiting = [];
    }
    for (const g of ['Männer', 'Frauen']) {
      const long = under(cup, g, /^Ergebnisse Athlet/).filter((t) => t.rows.length > 9).map((t) => standings(t));
      const total = rankings.find((r) => r.name === `Gesamtweltcup ${g}`);
      if (total) total.rows = newest([total.rows, ...long]);
    }

    const plan = worlds.find((t) => t.heading === 'Zeitplan');
    const sides = plan?.rows[0].map((c) => c.text) ?? [];
    for (const r of plan?.rows.slice(1) ?? []) {
      const day = date(r[0].text, season);
      for (const x of [1, 3]) {
        const hm = /^(\d{1,2}):(\d{2})/.exec(r[x]?.text ?? '');
        const name = race(r[x + 1]?.text ?? '');
        if (!day || !hm || !/staffel|sprint|verfolgung|einzel|massenstart/i.test(name)) continue;
        const group = /mixed/i.test(name) ? 'Mixed' : sides[x];
        const what = group === 'Mixed' ? name : `${name} ${group}`;
        const rows = worlds.filter((t) => t.path.includes(group) && t.heading.replace(/ \d.*$/, '') === name).map(results).find((l) => l.length > 2) ?? [];
        events.push(event(day, 'Weltmeisterschaft', what, group, { place: host(text, season), rows, sessions: timed(day, `${pad(hm[1])}:${hm[2]}`, what, 1.5) }));
      }
    }
    return { events, lists, rankings };
  },
};
const SPORTS = { skispringen: jumping, skialpin: alpine, biathlon };
const ORDER = ['Mixed', 'Frauen', 'Männer'];

/** Aus dem Wikitext einer Saison werden Termine, Ergebnisse und Wertungen. `texts`: Artikel in der Reihenfolge von `titles` */
export function parse(sport, season, texts) {
  const { events: raw, lists, rankings } = SPORTS[sport].read(texts.map((t) => tables(t ?? '')), season, texts[0] ?? '');
  const details = new Map(), seen = new Map(), used = new Set();
  const list = raw.sort((a, b) => (a.sessions?.[0].start ?? a.day).localeCompare(b.sessions?.[0].start ?? b.day) || ORDER.indexOf(a.group) - ORDER.indexOf(b.group)).map(({ day, rows = [], sessions, cancelled, until = day, ...e }) => {
    const base = `${season}-${slug(`${e.name} ${e.what ?? ''}`)}`;
    const nth = (seen.get(base) ?? 0) + 1;
    seen.set(base, nth);
    const id = nth > 1 ? `${base}-${nth}` : base;
    const done = !cancelled && rows.length > 2;
    if (done) {
      const long = lists[e.group].filter((l) => !used.has(l) && l.length > rows.length && head(l) === head(rows)).sort((a, b) => Number(!!b[0].value) - Number(!!a[0].value) || b.length - a.length)[0];
      if (long) used.add(long);
      details.set(id, { parts: [{ name: 'Ergebnis', rows: long ?? rows }] });
    }
    // Teilen sich zwei den Sieg, stehen beide da. Geschützte Leerzeichen, weil die App sonst nur den Nachnamen zeigt.
    const first = rows.filter((r) => r.pos === 1).map((r) => r.name);
    const top = first.length > 1 ? [first.map((n) => surname(n).replaceAll(' ', '\u00a0')).join('\u00a0/\u00a0'), ...rows.slice(first.length).map((r) => r.name)] : rows.slice(0, 3).map((r) => r.name);
    return { id, season, ...e, start: sessions?.[0].start ?? `${day}T12:00:00Z`, end: sessions?.[0].end ?? `${until}T21:00:00Z`, sessions, cancelled: cancelled || undefined, top: done ? top : undefined };
  });
  const label = `${season}/${pad((season + 1) % 100)}`;
  // Männer und Frauen einer Wertung stehen nebeneinander, der Gesamtweltcup zuerst.
  const base = (r) => r.name.replace(/ (Männer|Frauen)$/, '');
  const order = [...new Set([...rankings.filter((r) => r.lead), ...rankings].map(base))];
  return { events: list, details, rankings: rankings.filter((r) => r.rows.length > 2).sort((a, b) => order.indexOf(base(a)) - order.indexOf(base(b))).map((r) => ({ season: label, ...r })) };
}

/** Alle drei Stunden, rund um ein offenes Ergebnis etwa stündlich */
export function wait(events, now) {
  const open = events.some((e) => !e.top && !e.cancelled && now > Date.parse(e.start) - 2 * HOUR && now < Date.parse(e.start) + 30 * HOUR);
  return (open ? 0.75 : 3) * HOUR;
}

export async function load(cfg, { previous, state, detail, now }) {
  const before = { events: previous?.events ?? [], rankings: previous?.rankings ?? [], details: new Map(), state };
  if (state.rules === RULES && now - (state.at ?? 0) < wait(before.events, now)) return before;
  const d = new Date(now);
  const year = d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0);
  const season = async (y) => {
    const { de, en = [], pl = [] } = SPORTS[cfg.key].titles(`${y}/${pad((y + 1) % 100)}`);
    const a = await pages(de), b = en.length ? await pages(en, { lang: 'en' }) : new Map();
    // Fehlt dieser Artikel, bleibt es bei den Männern beim Podest.
    const c = pl.length ? await pages(pl, { lang: 'pl' }).catch(() => new Map()) : new Map();
    return parse(cfg.key, y, [...de.map((t) => a.get(t)?.text), ...en.map((t) => b.get(t)?.text), ...pl.map((t) => c.get(t)?.text)]);
  };
  let result = await season(year);
  const fresh = result.events.some((e) => e.top);
  // Bis zum ersten Ergebnis bleibt die vergangene Saison stehen.
  if (!fresh) result = { events: [...before.events.filter((e) => e.season < year), ...result.events], rankings: before.rankings, details: result.details };
  const old = before.events.filter((e) => e.season === year).length;
  if (!result.events.length || result.events.length < old * 0.7) throw new Error(`nur ${result.events.length} statt ${old} Termine gelesen`);
  // Ein umgebauter Artikel soll keine Wertung verschwinden lassen.
  if (fresh) for (const r of before.rankings) if (r.season === result.rankings[0]?.season && !result.rankings.some((x) => x.name === r.name)) result.rankings.push(r);
  const details = new Map();
  for (const [id, file] of result.details) if (JSON.stringify(await detail(id)) !== JSON.stringify(file)) details.set(id, file);
  return { events: result.events, rankings: result.rankings, details, state: { at: now, rules: RULES } };
}
