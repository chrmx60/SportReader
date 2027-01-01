/**
 * Prüft die Weltcup-Prognosen an abgeschlossenen Saisons: Nach 25, 40, 55 und 75 % der Rennen wird geschätzt und mit dem
 * Endstand verglichen. Gerechnet wird überall mit den heutigen Punkten. Die Ergebnisse kommen aus der Wikipedia.
 * Aufruf: node scripts/backtest-series.mjs [2025 2024 ...], je Jahr der Beginn der Saison.
 */
import { simulate } from './lib/worldcup.mjs';
import { MODEL } from './lib/seriescast.mjs';
import { pages } from './lib/wiki.mjs';
import { tables } from './lib/wikitable.mjs';

const years = process.argv.slice(2).length ? process.argv.slice(2).map(Number) : [2025, 2024, 2023, 2022];
const label = (y) => `${y}/${String((y + 1) % 100).padStart(2, '0')}`;
const ALPINE = { Abfahrt: 'downhill', 'Super-G': 'super-G', Riesenslalom: 'giant slalom', Slalom: 'slalom' };
const NAMES = { Ez: 'Einzel', Sp: 'Sprint', Vf: 'Verfolgung', Ms: 'Massenstart' };
const titles = {
  pl: (y) => [`Puchar Świata w skokach narciarskich ${y}/${y + 1}`],
  de: (y) => [`Skisprung-Weltcup ${label(y)}`, `Biathlon-Weltcup ${label(y)}`],
  en: (y) => ["Men's", "Women's"].flatMap((s) => Object.values(ALPINE).map((d) => `${y + 1} Alpine Skiing World Cup – ${s} ${d}`)),
};
const text = new Map();
for (const lang of Object.keys(titles)) for (const [t, p] of await pages(years.flatMap(titles[lang]), { lang })) text.set(t, p.text);

const who = (raw) => ([...raw.matchAll(/\[\[(?!(?:Datei|File|Plik|Image|Bild):)(?:[^\]|]*\|)?([^\]|]*)\]\]/g)].at(-1)?.[1]
  ?? /\{\{[A-Z]{3}\|(.*?)\}\}/.exec(raw)?.[1].split('|').at(-1).replace(/^Ziel=/, ''))?.replace(/ \([^)]*\)$/, '').trim();
/** Spalten eines Ergebnisrasters, der Beste zuerst. down: Die Zellen nennen Punkte statt Plätze. */
function races(table, name, from, to, size, down) {
  const out = [];
  for (let x = from; x < Math.max(...table.rows.map((r) => r.length)) - to; x++) {
    const rows = table.rows.flatMap((r) => {
      const n = r[name] && r[x] !== r[name] && who(r[name].raw), v = /^\d+$/.exec((r[x]?.text ?? '').split('\n')[0].trim());
      return n && v && Number(v[0]) ? [[n, Number(v[0])]] : [];
    }).sort((a, b) => (down ? b[1] - a[1] : a[1] - b[1]));
    if (rows.length > 9) out.push({ x, order: rows.slice(0, size).map((r) => r[0]) });
  }
  return out;
}
const seasons = [];
for (const y of years) for (const [g, heading] of [['Männer', /Männer|Herren/], ['Frauen', /Frauen|Damen/]]) {
  const jump = g === 'Männer' ? tables(text.get(titles.pl(y)[0]) ?? '').find((t) => t.rows.length > 60 && t.rows.slice(0, 4).some((r) => /Zawodnik/.test(r[0]?.raw)))
    : tables(text.get(titles.de(y)[0]) ?? '').find((t) => t.path.some((p) => heading.test(p)) && t.path.includes('Einzelergebnisse') && t.rows.length > 20);
  if (jump) seasons.push({ key: 'skispringen', y, races: races(jump, ...(g === 'Männer' ? [0, 1, 0] : [1, 2, 1]), 30).map((r) => ({ ...r, kind: 'Einzel' })) });
  const shots = tables(text.get(titles.de(y)[1]) ?? '').find((t) => t.path.some((p) => heading.test(p)) && /^Ergebnisse Athlet/.test(t.heading) && t.rows.length > 40);
  if (shots) seasons.push({ key: 'biathlon', y, races: races(shots, 1, 2, 1, 40).map((r) => ({ ...r, kind: NAMES[shots.rows[1][r.x]?.text] ?? 'Einzel' })) });
  const ski = Object.keys(ALPINE).flatMap((kind, i) => {
    const t = tables(text.get(titles.en(y)[(g === 'Frauen' ? 4 : 0) + i]) ?? '').find((x) => x.path.includes('Standings') && x.rows.length > 15);
    const head = t?.rows.find((r) => r.some((c) => /vertical header/.test(c.raw)));
    return t ? races(t, 1, 2, 1, 30, true).map((r) => ({ ...r, kind, day: Date.parse(`${/\d{1,2} \w{3}\w* \d{4}/.exec(head?.[r.x]?.raw ?? '')?.[0]} UTC`) || 0 })) : [];
  });
  seasons.push({ key: 'skialpin', y, races: ski.sort((a, b) => a.day - b.day) });
}

const sum = (list, points) => { const m = new Map(); for (const r of list) r.order.forEach((n, i) => m.set(n, (m.get(n) ?? 0) + (points[i] ?? 0))); return m; };
const ranked = (m) => [...m].sort((a, b) => b[1] - a[1]).map(([n]) => n);
const all = [];
for (const s of seasons.filter((x) => x.races.length > 15)) for (const part of [0.25, 0.4, 0.55, 0.75]) {
  const model = MODEL[s.key], points = model.points(), cut = Math.round(s.races.length * part), done = s.races.slice(0, cut), rest = s.races.slice(cut);
  for (const kind of [null, ...(s.key === 'skispringen' ? [] : new Set(s.races.map((r) => r.kind)))]) {
    const mine = (list) => list.filter((r) => !kind || r.kind === kind);
    if (!mine(rest).length || !mine(done).length) continue;
    const base = sum(mine(done), points), end = ranked(sum(mine(s.races), points)), now = ranked(base);
    const result = simulate({ done, left: mine(rest).map((r) => r.kind), base, points: (_, p) => points[p] ?? 0, size: points.length }, model, { runs: 800, seed: s.y });
    for (const n of new Set([...result.keys(), ...end.slice(0, 3)])) [1, 3].forEach((top, i) => {
      const within = (list) => { const at = list.indexOf(n); return at >= 0 && at < top ? 1 : 0; };
      all.push({ set: `${s.key.padEnd(12)}${kind ? 'Disziplin' : 'Gesamt   '} ${top === 1 ? 'Sieg ' : 'Top 3'}`, id: [s.key, s.y, s.races[0].order[0], part, kind, top].join(), p: result.get(n)?.top[i] ?? 0, y: within(end), naive: within(now) });
    });
  }
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const error = (list, f) => { const m = new Map(); for (const x of list) m.set(x.id, (m.get(x.id) ?? 0) + (x[f] - x.y) ** 2); return mean([...m.values()]).toFixed(3); };
console.log('Quadratischer Fehler je Wertung, kleiner ist besser');
for (const set of [...new Set(all.map((x) => x.set))].sort()) { const r = all.filter((x) => x.set === set); console.log(`  ${set}  Prognose ${error(r, 'p')}   Stand bleibt so ${error(r, 'naive')}`); }
console.log('Geschätzt und eingetreten');
const edges = [0.01, 0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 0.95, 1.01];
for (let i = 1; i < edges.length; i++) {
  const r = all.filter((x) => x.p >= edges[i - 1] && x.p < edges[i]);
  if (r.length) console.log(`  ${(mean(r.map((x) => x.p)) * 100).toFixed(1).padStart(5)} %  ${(mean(r.map((x) => x.y)) * 100).toFixed(1).padStart(5)} %  (${r.length})`);
}
