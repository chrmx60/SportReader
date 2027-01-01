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
 * points: Punkte je Platz. sets: welche Wertungen es gibt und welche Rennen dafür zählen.
 * Geprüft an 9 (Skispringen Männer), 5 (Frauen), 10 (Ski alpin), 20 (Biathlon), 12 (Formel 1) und 35 (MotoGP, Moto2, Moto3) Saisons.
 * In der Formel 1 war die Chance auf den Titel dabei nicht besser als „der Führende gewinnt“, deshalb nur die ersten drei.
 */
export const MODEL = {
  skispringen: { spread: 0.7, half: 10, rate: 3, drift: 0.4, points: () => SKI, link: () => 1, sets: winter },
  skialpin: { spread: 0.85, half: 12, rate: 2, drift: 0.3, points: () => SKI, link: (a, b) => (a === b ? 1 : 0.4 * (NEAR[a]?.[b] ?? 0)), sets: winter },
  biathlon: { spread: 1, half: 15, rate: 2, drift: 0.2, points: () => BIATHLON, link: (a, b) => (a === b ? 1 : 0.7), sets: winter },
  motogp: { spread: 1, half: 10, rate: 3, drift: 0.4, points: (kind) => (kind === 'Sprint' ? [12, 9, 7, 6, 5, 4, 3, 2, 1] : [25, 20, 16, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]), link: () => 1,
    sets: (events) => [{ title: 'MotoGP', races: motor(events, ['Rennen', 'Sprint'], () => true) }, ...['Moto2', 'Moto3'].map((c) => ({ title: c, races: motor(events, [c], () => false) }))] },
  f1: { spread: 1, half: 12, rate: 3, drift: 0.3, points: (kind) => (kind === 'Sprint' ? [8, 7, 6, 5, 4, 3, 2, 1] : [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]), link: () => 1, goals: [['Top 3', 3]],
    sets: (events) => [{ title: 'Fahrer', races: motor(events, ['Rennen', 'Sprint'], (e) => e.sessions?.some((x) => x.name === 'Sprint')) }] },
};
const GOALS = [['Sieg', 1], ['Top 3', 3]];
const EARLY = 5; // Termine, vorher sagen die Ergebnisse zu wenig
const SKIP = /Staffel|Team|Mannschaft|Kombination/;

/** Männer und Frauen, Gesamtweltcup und Disziplinen. Ein Termin ist genau ein Rennen. */
function winter(events) {
  return ['Männer', 'Frauen'].flatMap((group) => {
    const races = events.filter((e) => e.group === group && e.what && !SKIP.test(e.what) && e.name !== 'Weltmeisterschaft').map((event) => ({ event, kind: event.what.replace(` ${group}`, ''), part: 0 }));
    const kinds = [...new Set(races.map((r) => r.kind))].filter((k) => !/^(Einzel|Skifliegen)$/.test(k) || races.some((r) => r.kind === 'Sprint'));
    return [{ title: `Gesamtweltcup ${group}`, races }, ...kinds.map((only) => ({ title: `${only} ${group}`, races, only }))];
  });
}
/** Ein Termin mit mehreren Rennen, `parts` sind ihre Namen in der Ergebnisdatei. sprint: Gibt es an diesem Wochenende auch einen Sprint? */
const motor = (events, parts, sprint) => events.filter((e) => !e.minor).flatMap((event) => parts.filter((p) => p !== 'Sprint' || sprint(event)).map((part) => ({ event, kind: part === 'Sprint' ? part : 'Rennen', part })));

/** details: Kennung des Termins → Ergebnisdatei */
export function seriesForecast(key, { events, rankings }, details, { runs = 4000 } = {}) {
  const model = MODEL[key];
  // Im Winter steht schon das nächste Jahr im Kalender, geschätzt wird die Saison, in der gerade gefahren wird.
  const season = Math.max(...events.filter((e) => e.top).map((e) => e.season));
  if (!model || !Number.isFinite(season)) return [];
  const goals = model.goals ?? GOALS, now = events.filter((e) => e.season === season && !e.cancelled);
  const sub = new Map([...details.values()].flatMap((d) => d.parts.flatMap((p) => p.rows)).concat(rankings.flatMap((r) => r.rows)).map((r) => [r.name, r.sub]));
  const out = [];
  for (const { title, races, only } of model.sets(now)) {
    const ranking = rankings.find((r) => r.name === title && String(r.season ?? season).startsWith(String(season)));
    const list = races.map(({ event, kind, part }) => {
      const parts = details.get(event.id)?.parts ?? [];
      const rows = (typeof part === 'number' ? parts[part] : parts.find((p) => p.name === part))?.rows ?? [];
      return { kind, done: !!event.top, id: event.id, order: rows.filter((r) => r.pos && r.pos <= 40).map((r) => r.name) };
    });
    // Vom Podest allein lässt sich nicht ablesen, wer sonst dabei war.
    const done = list.filter((r) => r.done && r.order.length > 9), left = list.filter((r) => !r.done && (!only || r.kind === only));
    if (!ranking || !left.length || new Set(done.map((r) => r.id)).size < EARLY || (only && !done.some((r) => r.kind === only))) continue;
    const result = simulate({ done: done.map((r) => ({ kind: r.kind, order: r.order.slice(0, Math.max(30, model.points(r.kind).length)) })), left: left.map((r) => r.kind), base: new Map(ranking.rows.map((r) => [r.name, r.points])),
      points: (kind, p) => model.points(kind)[p] ?? 0, size: 40 }, model, { runs, seed: season, goals: goals.map((g) => g[1]) });
    const rows = [...result].map(([name, r]) => ({ name, sub: sub.get(name)?.split(',')[0], points: Math.round(r.points), chances: r.top.map((p) => Math.round(p * 1000) / 1000) }))
      .filter((r) => r.chances.at(-1) >= 0.01).sort((a, b) => b.chances[0] - a.chances[0] || b.chances.at(-1) - a.chances.at(-1) || b.points - a.points);
    out.push({ name: title, goals: goals.map((g) => g[0]), left: new Set(left.map((r) => r.id)).size, rows });
  }
  return out;
}
