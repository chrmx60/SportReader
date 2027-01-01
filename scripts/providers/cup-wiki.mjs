/** Turniere aus der deutschen Wikipedia: Spiele, Gruppen und Turnierbaum stehen dort in Vorlagen. */
import { slugify } from '../../config/teams.mjs';
import { countryOf } from '../lib/country.mjs';
import { pages } from '../lib/wiki.mjs';
import { plain, tables, templates } from '../lib/wikitable.mjs';

const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const offset = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', timeZoneName: 'longOffset' });
/** Deutsche Ortszeit zu UTC. Ohne eindeutige Uhrzeit gilt der Termin als vorläufig. */
export function when(date, clock) {
  const d = /(\d+)\.\s*(\p{L}+)\s*(\d{4})/u.exec(plain(date ?? ''));
  const month = d ? MONTHS.indexOf(d[2].toLowerCase()) : -1;
  if (month < 0) return null;
  const times = [...plain(clock ?? '').matchAll(/(\d{1,2})[:.](\d{2})/g)];
  const [h, min] = times.length ? [+times[0][1], +times[0][2]] : [12, 0];
  const local = Date.UTC(+d[3], month, +d[1], h, min);
  const hours = +(/GMT([+-]\d+)/.exec(offset.format(new Date(local)))?.[1] ?? 0);
  return { utc: new Date(local - hours * 36e5).toISOString().replace('.000Z', 'Z'), tentative: times.length !== 1 || undefined };
}

const pair = (s) => { const m = /(\d+)\s*:\s*(\d+)/.exec(plain((s ?? '').replace(/\{\{0\}\}/g, ''))); return m && [+m[1], +m[2]]; };
/** Endstand: Siebenmeter oder Verlängerung stehen beim Handball in eigenen Feldern, beim Eishockey hinter dem Ergebnis. */
export function score(p) {
  const shootout = pair(p.nach7m), extra = pair(p['verlängerung2']) ?? pair(p['verlängerung1']), full = pair(p.ergebnis);
  if (!full) return null;
  const note = plain((p.ergebnis ?? '').replace(/&thinsp;/g, ' '));
  return { value: shootout ?? extra ?? full, decided: shootout || /n\.\s*P/.test(note) ? 'SO' : extra || /n\.\s*V/.test(note) ? 'OT' : null };
}

const SHORT = { 'Vereinigte Staaten': 'USA', 'Bosnien und Herzegowina': 'Bosnien-Herzegowina', 'Vereinigtes Königreich': 'Großbritannien' };
/** Team aus einer Zelle: {{DEU|#}} Deutschland, {{DEU|Deutsche …nationalmannschaft}} oder „1. Gruppe A“ */
export function teamIn(raw) {
  const iso3 = /\{\{([A-Z]{3})(?:-\d+)?[|}]/.exec(raw ?? '')?.[1];
  const name = plain((raw ?? '').replace(/\{\{[^{}]*\}\}/g, '').replace(/<sup>.*?<\/sup>/g, '')).replace(/\s*\([^)]*\)$/, '').trim();
  const land = iso3 && iso3 !== 'NIX' ? countryOf(iso3) : undefined;
  if (land || (name && countryOf(name))) {
    const { flag, code } = land ?? countryOf(name);
    const full = SHORT[name || land.name] ?? (name || land.name);
    return { slug: code.toLowerCase(), name: full, short: full, code, flag, colors: [] };
  }
  const label = name.replace(/^([IVX]+|[A-H])\s*(\d)$/, '$2. Gruppe $1');
  return { slug: `offen-${slugify(label) || 'x'}`, name: label || 'Offen', short: label || 'Offen', colors: [], open: true };
}

const PLACES = /^(Viertelfinale|Halbfinale|Finale|Achtelfinale|Spiel um Platz \d+)$/;
export function toCup(text, cfg) {
  const inSection = (path) => !cfg.section || path.includes(cfg.section);
  const teams = new Map();
  const use = (raw) => { const t = teamIn(raw); if (!teams.has(t.slug)) teams.set(t.slug, t); return t.slug; };
  const all = templates(text, /^(Handballbox|Eishockeybox|Handballtabelle\/Zeile-International|Turnierplan8)/).filter((t) => inSection(t.path));
  const place = (path) => {
    const name = path.at(-1);
    const stage = cfg.stages.find((s) => path.includes(s.name) && /^Gruppe /.test(name));
    return { stage, round: PLACES.test(name) ? name : stage ? name : null };
  };

  const counts = new Map(), stageOf = new Map();
  const matches = [];
  for (const { params: p, path, name } of all.filter((t) => /box$/.test(t.name))) {
    const { round, stage } = place(path);
    const at = when(p.datum, p.zeit);
    if (!round || !at) continue;
    if (stage) stageOf.set(round, stage);
    const n = (counts.get(round) ?? 0) + 1;
    counts.set(round, n);
    const s = score(p);
    const town = name === 'Eishockeybox' ? [p.stadion, p.ort].filter(Boolean).join(', ') : p.stadion;
    matches.push({
      // Reihenfolge im Artikel, bleibt gleich, auch wenn Teams erst später feststehen
      id: `${cfg.key}-${slugify(round)}-${n}`, round: null, roundName: round, ...at, home: use(p.team1), away: use(p.team2),
      status: s ? 'final' : 'scheduled', hs: s?.value[0] ?? null, as: s?.value[1] ?? null, decided: s?.decided ?? null, goals: [], venue: town ? plain(town) : null,
    });
  }
  matches.sort((a, b) => a.utc.localeCompare(b.utc) || a.id.localeCompare(b.id));

  const stages = [];
  for (const s of cfg.stages) {
    const groups = new Map();
    const add = (name, slug) => { const g = groups.get(name) ?? groups.set(name, new Set()).get(name); g.add(slug); };
    for (const t of all) if (/^Handballtabelle/.test(t.name) && place(t.path).stage === s) add(t.path.at(-1), use(t.params.Verein));
    // Vor dem Spielplan steht nur eine Übersicht mit einer Spalte je Gruppe da.
    if (!groups.size && s.draw) for (const t of tables(text)) {
      if (!t.rows[0]?.every((c) => /^Gruppe [A-Z]\b/.test(c.text))) continue;
      for (const row of t.rows.slice(1)) row.forEach((c, i) => { if (/\{\{[A-Z]{3}\|/.test(c.raw) && t.rows[0][i]) add(t.rows[0][i].text.replace(/\s*\(.*/, ''), use(c.raw)); });
      break;
    }
    if (!groups.size) for (const m of matches) if (stageOf.get(m.roundName) === s) { add(m.roundName, m.home); add(m.roundName, m.away); }
    if (groups.size) stages.push({ name: s.name, advance: s.advance, carry: s.carry, groups: [...groups].map(([name, set]) => ({ name, teams: [...set] })) });
  }

  const tree = all.find((t) => /^Turnierplan8/.test(t.name) && /Viertelfinale/.test(t.params.RD1 ?? 'Viertelfinale'));
  if (tree) {
    const side = (r, i) => { const raw = tree.params[`RD${r}-team${i}`]; return use(raw && !teamIn(raw).open ? raw : tree.params[`RD${r}-seed${i}`] ?? ''); };
    stages.push({
      name: 'K.-o.', knockout: true, fixed: !/ReSeed/i.test(tree.name),
      plan: ['Viertelfinale', 'Halbfinale', 'Finale'].map((name, r) => ({ name, slots: Array.from({ length: 4 >> r }, (_, i) => [side(r + 1, 2 * i + 1), side(r + 1, 2 * i + 2)]) })),
    });
  } else if (matches.some((m) => PLACES.test(m.roundName))) stages.push({ name: 'K.-o.', knockout: true });
  return { sport: cfg.kind, season: cfg.season, start: cfg.start, end: cfg.end, place: cfg.place, own: cfg.own, teams: [...teams.values()], matches, stages };
}

const HOUR = 36e5;
/** An Spieltagen bei jedem Lauf nachsehen, sonst alle sechs Stunden. */
export const stale = (cup, at, now) => now - (at ?? 0) > 6 * HOUR
  || !!cup?.matches.some((m) => m.status !== 'final' && Date.parse(m.utc) + HOUR < now && Date.parse(m.utc) + 30 * HOUR > now);

export async function load(cfg, { previous, state, now }) {
  const same = JSON.stringify([cfg.article, cfg.stages]);
  if (previous?.cup && state.same === same && !stale(previous.cup, state.at, now)) return { events: [], rankings: [], details: new Map(), state, cup: previous.cup };
  const page = (await pages([cfg.article])).get(cfg.article);
  if (!page?.text) throw new Error(`Artikel fehlt: ${cfg.article}`);
  const cup = toCup(page.text, cfg);
  // Ein halb gelöschter oder umgebauter Artikel darf den letzten Stand nicht verdrängen.
  if (!cup.teams.some((t) => !t.open) || cup.matches.length < (previous?.cup?.matches.length ?? 0) * 0.8) throw new Error(`Artikel nicht lesbar: ${cfg.article}`);
  return { events: [], rankings: [], details: new Map(), state: { at: now, same }, cup };
}
