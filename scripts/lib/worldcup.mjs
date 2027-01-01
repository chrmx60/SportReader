/**
 * Prognose für Wertungen nach Rennpunkten: Gesamtweltcup, Disziplinen, Fahrer-WM.
 *
 * Aus den Platzierungen der laufenden Saison wird je Sportler eine Stärke geschätzt (Plackett-Luce mit zeitlicher Gewichtung,
 * wie bei Henderson und Kirrane 2018 für die Formel 1 und bei Glickman und Hennessy 2015 für den Ski-Weltcup), dazu,
 * wie oft er überhaupt punktet: Ausfälle, Pausen und verpasste Finals zählen gleich. Danach werden die restlichen Rennen
 * oft durchgespielt. Prüfung an früheren Saisons: scripts/backtest-series.mjs.
 */
import { random } from './forecast.mjs';

/** Wahrscheinlichste Stärken, zur Mitte gezogen (`spread`), solange wenige Rennen vorliegen. races: [{ order, weight }] */
export function fit(races, n, { spread }) {
  const theta = new Float64Array(n), info = new Float64Array(n), grad = new Float64Array(n);
  const prior = 1 / spread ** 2;
  for (let step = 0; step < 60; step++) {
    grad.fill(0); info.fill(0);
    for (const { order, weight } of races) {
      // Von hinten: Summe aller, die beim jeweiligen Platz noch zur Wahl stehen
      let sum = 0;
      const sums = new Array(order.length);
      for (let i = order.length - 1; i >= 0; i--) sums[i] = sum += Math.exp(theta[order[i]]);
      let a = 0, b = 0;
      for (let i = 0; i < order.length; i++) {
        const e = Math.exp(theta[order[i]]);
        if (i < order.length - 1) { a += 1 / sums[i]; b += 1 / sums[i] ** 2; grad[order[i]] += weight; }
        grad[order[i]] -= weight * e * a;
        info[order[i]] += weight * (e * a - e * e * b);
      }
    }
    for (let i = 0; i < n; i++) theta[i] += 0.7 * (grad[i] - prior * theta[i]) / (info[i] + prior);
  }
  return { theta, error: info.map((x) => Math.sqrt(1 / (x + prior))) };
}

/**
 * done: [{ kind, order: [[name], ...] }] in zeitlicher Folge, der Beste zuerst. left: Art jedes Rennens, das noch kommt.
 * base: Punkte je Name. points(kind, platz ab 0). link(a, b): wie viel ein Rennen der Art a über b aussagt.
 * goals: bis zu welchem Platz gezählt wird. Ergebnis: Map Name → { points, top: [Chance je Ziel] }
 */
export function simulate({ done, left, base, points, size = 30 }, { spread, half, rate, drift, link }, { runs = 4000, seed = 1, goals = [1, 3] } = {}) {
  const names = [...new Set([...done.flatMap((r) => r.order), ...base.keys()])];
  const at = new Map(names.map((x, i) => [x, i]));
  const n = names.length;
  const rand = random(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  // Gamma (Marsaglia und Tsang) für die Streuung der Punktequote
  const gamma = (k) => {
    if (k < 1) return gamma(k + 1) * rand() ** (1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) { const x = gauss(), v = (1 + c * x) ** 3; if (v > 0 && Math.log(1 - rand()) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v; }
  };
  const kinds = [...new Set(left)].map((kind) => {
    const races = done.map((r, i) => ({ order: r.order.map((x) => at.get(x)), weight: link(r.kind, kind) * 0.5 ** ((done.length - 1 - i) / half) })).filter((r) => r.weight > 0.01);
    const hit = new Float64Array(n), all = races.reduce((s, r) => s + r.weight, 0);
    for (const r of races) for (const i of r.order) hit[i] += r.weight;
    const share = races.length ? races.reduce((s, r) => s + r.weight * r.order.length, 0) / all / n : 0;
    const { theta, error } = fit(races, n, { spread });
    return { kind, theta, error: error.map((e) => Math.hypot(e, drift)), good: hit.map((h) => h + rate * share), bad: hit.map((h) => all - h + rate * (1 - share)), count: left.filter((k) => k === kind).length };
  });
  const start = names.map((x) => base.get(x) ?? 0);
  const sum = new Float64Array(n), total = new Float64Array(n), skill = new Float64Array(n), often = new Float64Array(n), form = new Float64Array(n);
  const top = names.map(() => new Float64Array(goals.length));
  const order = names.map((_, i) => i), most = Math.max(...goals);
  for (let run = 0; run < runs; run++) {
    sum.set(start);
    for (const k of kinds) {
      for (let i = 0; i < n; i++) { const a = gamma(k.good[i]); often[i] = a / (a + gamma(k.bad[i])); skill[i] = k.theta[i] + gauss() * k.error[i]; }
      for (let c = 0; c < k.count; c++) {
        const field = [];
        for (let i = 0; i < n; i++) if (rand() < often[i]) { form[i] = skill[i] - Math.log(-Math.log(1 - rand() || 1e-300)); field.push(i); }
        field.sort((a, b) => form[b] - form[a]);
        for (let p = 0; p < field.length && p < size; p++) sum[field[p]] += points(k.kind, p);
      }
    }
    const best = order.slice().sort((a, b) => sum[b] - sum[a]).slice(0, most);
    goals.forEach((g, x) => { for (let p = 0; p < g && p < best.length; p++) top[best[p]][x]++; });
    for (let i = 0; i < n; i++) total[i] += sum[i];
  }
  return new Map(names.map((x, i) => [x, { points: total[i] / runs, top: [...top[i]].map((c) => c / runs) }]));
}
