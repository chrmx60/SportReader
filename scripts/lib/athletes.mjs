/**
 * Einzelsportler aus den Ergebnissen der Sportarten ohne Vereine, reine Rechnung ohne Abrufe.
 * Alles, was in einer Ergebnisliste, einem Turnierbaum oder einer Wertung steht, landet bei seiner Person.
 */
import { athleteSlug, isTeamwork, nameKey } from '../../src/lib/athletes.ts';
import { countryOf } from './country.mjs';

/** „Alex Fitzpatrick und Matt Fitzpatrick“, „A & B“ */
const persons = (name) => (name ?? '').split(/ und | & /).map((n) => n.replace(/\s+/g, ' ').trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase())).filter((n) => n.includes(' ') && n.length < 50 && !/^Nr\. \d/.test(n) && !countryOf(n));
const country = (sub) => { const first = sub?.split(',')[0].trim(); return first && countryOf(first) ? first : undefined; };
const genderOf = (t = '') => (/Frauen/.test(t) ? 'Frauen' : /Männer/.test(t) ? 'Männer' : undefined);
/** Zwischenstände im Golf sagen nichts über das Ergebnis. */
const MAIN = /^(Ergebnis|Endstand|Rennen|Gesamtwertung|Moto[23])$/;
/** Nebenwertungen und Trainings zählen nicht, ein Etappensieg schon. */
const EXTRA = /^(Sprint|Qualifying|\d+\. Etappe|Prolog)$/;

/**
 * @param field Kürzel aus FIELDS
 * @returns { kürzel: Athlete }, Format in src/lib/athletes.ts
 * @param list  [{ key, events, rankings, files: Map(Termin → Ergebnisdatei) }]
 */
export function collect(field, list) {
  const people = new Map(), events = {}, seen = new Map();
  const who = (key, name, { sub, group, flag } = {}) => {
    const slug = athleteSlug(key, name);
    if (!people.has(slug)) people.set(slug, { name, results: [] });
    const p = people.get(slug);
    if (sub) p.sub = sub;
    if (group) p.group ??= group;
    const f = flag ?? (sub && countryOf(sub)?.flag);
    if (f) p.flag = f;
    return p;
  };
  for (const { key, events: all, rankings, files } of list) {
    for (const e of all) {
      const file = files.get(e.id);
      if (!file && !e.top) continue;
      // Ein Major steht im Golf in zwei Touren, zählt aber einmal.
      const same = `${nameKey(e.name)} ${e.what ?? ''} ${e.end.slice(0, 10)}`;
      if (list.length > 1 && seen.has(same) && seen.get(same) !== key) continue;
      seen.set(same, key);
      const id = `${key}/${e.id}`;
      const mine = new Map();
      const note = (name, info, row) => {
        const p = who(key, name, info);
        if (!mine.has(p)) mine.set(p, { e: id });
        const r = mine.get(p);
        row(r, p);
      };
      const group = genderOf(e.what ?? e.group);
      const team = isTeamwork(e.what);
      for (const part of file?.parts ?? []) {
        if (isTeamwork(part.name) || !(MAIN.test(part.name) || EXTRA.test(part.name))) continue;
        for (const row of part.rows) {
          // Bei Staffeln stehen die Namen in der zweiten Zeile.
          const names = team ? (row.sub ?? '').split(', ').flatMap(persons) : !row.sub && key === 'radsport' ? [] : persons(row.name);
          const land = country(row.sub);
          const info = team ? { group } : { group, sub: key === 'f1' || key === 'motogp' ? row.sub : land };
          for (const n of names) note(n, info, (r) => {
            if (MAIN.test(part.name)) {
              r.p = row.pos;
              if (row.value && (row.pos == null || field === 'golf' || field === 'lpga')) r.v = row.value;
              if (/^Moto/.test(part.name)) r.w = part.name;
            } else if (row.pos && (row.pos <= 3 || !/Etappe|Prolog/.test(part.name))) (r.x ??= []).push([part.name, row.pos]);
          });
        }
      }
      const { draw } = file ?? {};
      if (draw) {
        const full = draw.rounds.some((r) => r.matches.some((m) => m && m.p[0] >= 0 && m.p[1] >= 0));
        draw.players.forEach((p, i) => {
          if (!full || !p.name.includes(' ')) return;
          const games = draw.rounds.flatMap((r) => r.matches.filter((m) => m?.p.includes(i)).map((m) => ({ r: r.name, m, k: m.p.indexOf(i) })));
          if (!games.length) return;
          const [name] = persons(p.name);
          if (!name) return;
          const end = games.at(-1);
          note(name, { flag: p.flag }, (r) => {
            r.round = end.r;
            const won = end.m.win === end.k;
            if (end.r === 'Finale' && end.m.win != null) r.p = won ? 1 : 2;
            else if (!e.top && (end.m.win == null || won)) r.on = true;
            r.m = games.filter((g) => g.m.p[1 - g.k] >= 0).map(({ r: round, m, k }) => ({
              r: round, o: draw.players[m.p[1 - k]].name, s: k ? m.sets.map(([a, b, t]) => (t == null ? [b, a] : [b, a, t])) : m.sets, w: m.win == null ? null : m.win === k, n: m.note,
            })).reverse();
          });
        });
      }
      // Ohne Ergebnisliste stehen wenigstens die ersten drei fest, im Tennis die beiden Finalisten.
      if (!team) (e.top ?? []).forEach((n, i) => persons(n).forEach((name) => note(name, { group }, (r) => { if (r.p === undefined) { r.p = i + 1; if (field === 'atp' || field === 'wta') r.round = 'Finale'; } })));
      for (const [p, r] of mine) p.results.push(r);
      for (const f of file?.finals ?? []) [f.a, f.b].forEach((side, k) => side.flatMap(persons).forEach((name) => {
        // Im Mixed stehen die Partner bei der anderen Tour.
        // Ein Endspiel im Einzel steht schon da, wenn es einen Turnierbaum oder einen Sieger gibt.
        if (f.name === 'Einzel' ? !mine.has(people.get(athleteSlug(key, name))) : f.name !== 'Mixed' || people.has(athleteSlug(key, name))) who(key, name).results.push({ e: id, w: f.name === 'Einzel' ? undefined : f.name, p: k + 1, round: 'Finale' });
      }));
      if (mine.size || file?.finals?.length) events[id] = { id: e.id, series: key, season: e.season, name: e.name, what: e.what, start: e.start, end: e.end, level: e.level };
    }
    for (const r of rankings) if (!isTeamwork(r.name)) for (const row of r.rows) for (const n of persons(row.name)) who(key, n, { sub: key === 'f1' || key === 'motogp' ? row.sub : country(row.sub), group: genderOf(r.name) });
  }
  const athletes = {};
  for (const [slug, p] of people) {
    p.results = p.results.map((r) => ({ ...r, e: events[r.e] })).sort((a, b) => b.e.end.localeCompare(a.e.end));
    athletes[slug] = p;
  }
  return athletes;
}

/** Bekannte zuerst: Platz in einer Wertung, dann Siege. */
export function weight(slug, athlete, list) {
  let best = 1000;
  for (const { key, rankings } of list) for (const r of rankings) if (!isTeamwork(r.name)) for (const row of r.rows) if (row.rank < best && athleteSlug(key, row.name) === slug) best = row.rank;
  return best - Math.min(athlete.results.filter((r) => r.p === 1).length, 20) / 21;
}
