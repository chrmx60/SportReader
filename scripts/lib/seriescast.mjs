/**
 * Prognosen für Sportarten ohne Vereine: macht aus Terminen, Ergebnissen und Wertungen die Eingaben für worldcup.mjs.
 * Ergebnis je Wertung: { name, goals, rows: [{ name, sub, points, chances }] }, nur wer noch eine Chance hat.
 */
import { simulate } from './worldcup.mjs';

const SKI = [100, 80, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const BIATHLON = [90, 75, 65, 55, 50, 45, 41, 37, 34, ...Array.from({ length: 31 }, (_, i) => 31 - i)];

/** Verwandte Disziplinen: Wer die Abfahrt beherrscht, fährt auch im Super-G vorn mit. */
const NEAR = { Abfahrt: { 'Super-G': 1 }, 'Super-G': { Abfahrt: 1, Riesenslalom: 0.5 }, Riesenslalom: { 'Super-G': 0.5, Slalom: 0.5 }, Slalom: { Riesenslalom: 0.5 } };

/**
 * spread: wie weit die Stärken auseinanderliegen. half: nach so vielen Rennen zählt ein Ergebnis nur noch halb.
 * rate: Gewicht des Durchschnitts bei der Frage, wie oft jemand punktet. drift: wie stark sich die Form noch ändert.
 * Geprüft an 9 (Skispringen Männer), 5 (Frauen), 10 (Ski alpin) und 20 (Biathlon) Saisons, scripts/backtest-series.mjs.
 */
export const MODEL = {
  skispringen: { spread: 0.7, half: 10, rate: 3, drift: 0.4, points: SKI, link: () => 1 },
  skialpin: { spread: 0.85, half: 12, rate: 2, drift: 0.3, points: SKI, link: (a, b) => (a === b ? 1 : 0.4 * (NEAR[a]?.[b] ?? 0)) },
  biathlon: { spread: 1, half: 15, rate: 2, drift: 0.2, points: BIATHLON, link: (a, b) => (a === b ? 1 : 0.7) },
};
const EARLY = 5; // Rennen, vorher sagen die Ergebnisse zu wenig
const SKIP = /Staffel|Team|Mannschaft|Kombination/;

/** details: Kennung des Termins → Ergebnisdatei */
export function seriesForecast(key, { events, rankings }, details, { runs = 4000 } = {}) {
  const model = MODEL[key];
  if (!model) return [];
  const out = [];
  for (const group of ['Männer', 'Frauen']) {
    const races = events.filter((e) => e.group === group && !e.cancelled && e.what && !SKIP.test(e.what) && e.name !== 'Weltmeisterschaft')
      .map((e) => ({ kind: e.what.replace(` ${group}`, ''), done: !!e.top, season: e.season, order: (details.get(e.id)?.parts[0].rows ?? []).filter((r) => r.pos && r.pos <= model.points.length).map((r) => r.name) }));
    // Vom Podest allein lässt sich nicht ablesen, wer sonst dabei war.
    const done = races.filter((r) => r.done && r.order.length > 9), left = races.filter((r) => !r.done);
    if (done.length < EARLY || !left.length) continue;
    const kinds = [...new Set(races.map((r) => r.kind))];
    const names = [['Gesamtweltcup', null], ...(kinds.length > 1 && key !== 'skispringen' ? kinds.map((k) => [k, k]) : [])];
    for (const [title, kind] of names) {
      const ranking = rankings.find((r) => r.name === `${title} ${group}`);
      const open = left.filter((r) => !kind || r.kind === kind);
      if (!ranking || !open.length || !done.some((r) => !kind || r.kind === kind)) continue;
      const base = new Map(ranking.rows.map((r) => [r.name, r.points]));
      const result = simulate({ done, left: open.map((r) => r.kind), base, points: (_, p) => model.points[p], size: model.points.length }, model, { runs, seed: races[0].season });
      const sub = new Map([...details.values()].flatMap((d) => d.parts[0].rows).concat(ranking.rows).map((r) => [r.name, r.sub]));
      const rows = [...result].map(([name, r]) => ({ name, sub: sub.get(name)?.split(',')[0], points: Math.round(r.points), chances: r.top.map((p) => Math.round(p * 1000) / 1000) }))
        .filter((r) => r.chances.at(-1) >= 0.01).sort((a, b) => b.chances[0] - a.chances[0] || b.chances[1] - a.chances[1] || b.points - a.points);
      out.push({ name: ranking.name, goals: ['Sieg', 'Top 3'], left: open.length, rows });
    }
  }
  return out;
}
