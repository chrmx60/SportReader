/**
 * Saisonprognose: Aus den Ergebnissen der laufenden Saison wird je Verein eine Stärke in Angriff und Abwehr geschätzt,
 * danach wird der Rest der Saison oft durchgespielt. Ausgegeben wird, wie oft ein Ziel erreicht wurde.
 *
 * Das Verfahren (Tore als Poisson-Verteilung mit Angriff, Abwehr und Heimvorteil, Maher 1982) ist üblich.
 * Die Stärken sind selbst nur geschätzt. Deshalb streuen sie in jedem Durchgang um ihre Unsicherheit,
 * sonst wären die Prognosen zu sicher. Prüfung an früheren Saisons: scripts/backtest.mjs.
 */
import { counts, standings } from '../../src/lib/table.ts';

/**
 * spread: wie weit Vereine einer Liga auseinanderliegen (logarithmisch).
 * drift: wie stark er sich bis zum Saisonende noch verändert.
 * tie: Anteil der knappen Siege, die in Wahrheit unentschieden nach regulärer Spielzeit stehen.
 * half: nach so vielen Tagen zählt ein Spiel nur noch halb.
 * xg: Gewicht der erwarteten Tore, wo es sie gibt. single: eine Stärke statt Angriff und Abwehr.
 * noise: Streuung der Tore im Vergleich zur Poisson-Verteilung (1). Im Handball wechselt der Ballbesitz, der Abstand schwankt viel weniger (gemessen 0,3 bis 0,35).
 * Gemeinsame Werte je Sportart, nicht je Liga: Sonst wären sie nur auf wenige Saisons abgestimmt.
 */
export const MODEL = {
  football: { spread: 0.25, drift: 0.1, tie: 0.07, half: 240, single: true },
  hockey: { spread: 0.2, drift: 0.02, tie: 0.15, xg: 0.5 },
  handball: { spread: 0.14, drift: 0.02, tie: 0, noise: 0.35, single: true },
};

/** Kleiner Zufallsgenerator mit festem Startwert: Ohne neues Ergebnis ändert sich keine Zahl. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normalverteilte Zahlen (Box-Muller) */
const normals = (rand) => {
  let spare = null;
  return () => {
    if (spare != null) { const x = spare; spare = null; return x; }
    const r = Math.sqrt(-2 * Math.log(1 - rand())), t = 2 * Math.PI * rand();
    spare = r * Math.sin(t);
    return r * Math.cos(t);
  };
};

/** Tore nach regulärer Spielzeit: Der Siegtreffer der Verlängerung zählt nicht zur Stärke. */
const regular = (m, hockey) => {
  const level = Math.min(m.hs, m.as);
  return hockey && m.decided ? [level, level] : [m.hs, m.as];
};

/** Wahrscheinlichste Stärken, zur Mitte der Liga gezogen, solange wenige Spiele vorliegen. */
export function strengths(league, matches, { spread, drift, half, xg = 0, single, noise = 1 }) {
  const hockey = league.sport === 'hockey';
  const at = new Map(league.teams.map((t, i) => [t.slug, i]));
  const n = at.size;
  const last = Math.max(...matches.map((m) => Date.parse(m.utc)));
  // Erwartete Tore auf das Niveau der echten Tore bringen
  const known = matches.filter((m) => m.xg);
  const scale = known.reduce((s, m) => s + regular(m, hockey)[0] + regular(m, hockey)[1], 0) / (known.reduce((s, m) => s + m.xg[0] + m.xg[1], 0) || 1);
  const games = matches.map((m) => {
    const goals = regular(m, hockey).map((g, i) => (xg && m.xg ? (1 - xg) * g + xg * scale * m.xg[i] : g));
    return [at.get(m.home), at.get(m.away), ...goals, half ? 0.5 ** ((last - Date.parse(m.utc)) / 864e5 / half) : 1];
  });
  const attack = new Float64Array(n), defence = new Float64Array(n);
  const prior = noise / spread ** 2;
  const weight = games.reduce((s, g) => s + g[4], 0);
  let home = Math.log((games.reduce((s, g) => s + g[2] * g[4], 0) + 1) / (weight + 1));
  let away = Math.log((games.reduce((s, g) => s + g[3] * g[4], 0) + 1) / (weight + 1));
  const error = { attack: new Float64Array(n), defence: new Float64Array(n) };
  for (let step = 0; step < 60; step++) {
    const sum = { h: 0, a: 0, gh: 0, ga: 0 };
    const scored = new Float64Array(n), toScore = new Float64Array(n), conceded = new Float64Array(n), toConcede = new Float64Array(n);
    for (const [h, a, x, y, w] of games) {
      const eh = w * Math.exp(home + attack[h] - defence[a]);
      const ea = w * Math.exp(away + attack[a] - defence[h]);
      sum.h += eh; sum.a += ea; sum.gh += w * x; sum.ga += w * y;
      scored[h] += w * x; toScore[h] += eh; conceded[a] += w * x; toConcede[a] += eh;
      scored[a] += w * y; toScore[a] += ea; conceded[h] += w * y; toConcede[h] += ea;
    }
    if (games.length) { home += Math.log((sum.gh + 1) / (sum.h + 1)); away += Math.log((sum.ga + 1) / (sum.a + 1)); }
    for (let i = 0; i < n; i++) {
      const up = scored[i] - toScore[i] - attack[i] * prior;
      const down = toConcede[i] - conceded[i] - defence[i] * prior;
      const both = (up + down) / (toScore[i] + toConcede[i] + 2 * prior);
      attack[i] += 0.5 * (single ? both : up / (toScore[i] + prior));
      defence[i] += 0.5 * (single ? both : down / (toConcede[i] + prior));
      error.attack[i] = Math.sqrt(noise / (toScore[i] + prior) + drift ** 2);
      error.defence[i] = Math.sqrt(noise / (toConcede[i] + prior) + drift ** 2);
    }
  }
  return { home, away, attack, defence, error };
}

/**
 * Spielt die Saison `runs`-mal zu Ende. Ergebnis je Verein: Häufigkeit jedes Platzes,
 * mittlere Punktzahl und, in Ligen mit Playoffs, wie oft er Viertelfinale, Halbfinale, Finale und Titel erreicht.
 */
export function simulate(league, { runs = 10000, model = MODEL[league.sport], seed = league.season } = {}) {
  const hockey = league.sport === 'hockey';
  const teams = league.teams.map((t) => t.slug);
  const at = new Map(teams.map((t, i) => [t, i]));
  const n = teams.length;
  const rand = random(seed);
  const done = league.matches.filter(counts);
  const split = league.split;
  const open = league.matches.filter((m) => m.status !== 'final' && /spieltag/i.test(m.roundName ?? 'Spieltag') && !(split && m.round > split.after));
  const left = open.map((m) => [at.get(m.home), at.get(m.away)]);
  const fit = strengths(league, done, model);
  const now = standings({ ...league, split: undefined });
  const base = { pts: new Int32Array(n), gf: new Int32Array(n), ga: new Int32Array(n) };
  for (const r of now) { const i = at.get(r.slug); base.pts[i] = r.points; base.gf[i] = r.gf; base.ga[i] = r.ga; }

  // Stehen die Gruppen fest, fehlen noch alle Paarungen, die nach der Teilung nicht gespielt sind.
  // Der Spielplan dafür kommt erst nach und nach, deshalb wird er hier nicht abgewartet.
  let groups = null;
  if (split && !left.length) {
    const table = standings(league).map((r) => at.get(r.slug));
    const played = new Set(done.filter((m) => m.round > split.after).map((m) => `${at.get(m.home)}/${at.get(m.away)}`));
    groups = [table.slice(0, split.size), table.slice(split.size)];
    for (const g of groups) for (const h of g) for (const a of g) if (h !== a && !played.has(`${h}/${a}`)) left.push([h, a]);
  }

  const normal = normals(rand);
  const poisson = (mean) => { const stop = Math.exp(-mean); let k = 0, p = rand(); while (p > stop) { k++; p *= rand(); } return k; };
  const goals = model.noise ? (mean) => Math.max(0, Math.round(mean + normal() * Math.sqrt(model.noise * mean))) : poisson;
  const win = league.sport === 'handball' ? 2 : 3;

  const attack = new Float64Array(n), defence = new Float64Array(n);
  const pts = new Int32Array(n), gf = new Int32Array(n), ga = new Int32Array(n);
  const play = (h, a) => {
    const eh = Math.exp(fit.home + attack[h] - defence[a]);
    const ea = Math.exp(fit.away + attack[a] - defence[h]);
    let x = goals(eh), y = goals(ea), extra = false;
    if (Math.abs(x - y) === 1 && rand() < model.tie) { if (x > y) x--; else y--; }
    if (x === y && hockey) { extra = true; if (rand() < eh / (eh + ea)) x++; else y++; }
    return [x, y, extra];
  };
  const score = (h, a) => {
    const [x, y, extra] = play(h, a);
    gf[h] += x; ga[h] += y; gf[a] += y; ga[a] += x;
    if (x === y) { pts[h]++; pts[a]++; }
    else { const [w, l] = x > y ? [h, a] : [a, h]; pts[w] += extra ? 2 : win; if (extra) pts[l]++; }
  };
  const luck = new Float64Array(n);
  const order = (list) => list.sort((a, b) => pts[b] - pts[a] || gf[b] - ga[b] - gf[a] + ga[a] || gf[b] - gf[a] || luck[a] - luck[b]);
  const all = teams.map((_, i) => i);

  const ranks = teams.map(() => new Int32Array(n));
  const total = new Float64Array(n);
  const stages = league.playoffs ? teams.map(() => ({ quarter: 0, semi: 0, final: 0, title: 0 })) : null;
  const real = seriesScore(league);
  const live = { score: (a, b) => real(teams[a], teams[b]), reach: (i, stage) => stages[i][stage]++ };
  for (let run = 0; run < runs; run++) {
    pts.set(base.pts); gf.set(base.gf); ga.set(base.ga);
    for (let i = 0; i < n; i++) {
      attack[i] = fit.attack[i] + normal() * fit.error.attack[i];
      defence[i] = fit.defence[i] + normal() * fit.error.defence[i];
      luck[i] = rand();
    }
    for (const [h, a] of left) score(h, a);
    let final;
    if (groups) final = groups.flatMap((g) => order([...g]));
    else if (split) {
      const table = order([...all]);
      final = [table.slice(0, split.size), table.slice(split.size)].flatMap((g) => {
        for (const h of g) for (const a of g) if (h !== a) score(h, a);
        return order(g);
      });
    } else final = order([...all]);
    final.forEach((i, r) => { ranks[i][r]++; total[i] += pts[i]; });
    if (stages) playoffs(final, play, league.playoffs, live);
  }
  return teams.map((slug, i) => ({
    slug, points: total[i] / runs, ranks: [...ranks[i]].map((x) => x / runs),
    stages: stages ? Object.fromEntries(Object.entries(stages[i]).map(([k, x]) => [k, x / runs])) : undefined,
  }));
}

const stageOf = { 8: 'quarter', 4: 'semi', 2: 'final', 1: 'title' };

/**
 * Playoffs im Ligasystem: { byes, wins } aus config/leagues.json. Die ersten `byes` Plätze steigen eine Runde später ein,
 * `wins` nennt je Runde die nötigen Siege, daraus ergibt sich auch die Zahl der Teilnehmer.
 * DEL: 7 gegen 10 und 8 gegen 9 auf zwei Siege, ab dem Viertelfinale auf vier.
 * In jeder Runde trifft der Beste auf den Schlechtesten. Der Bessere beginnt zu Hause, dann im Wechsel.
 * score: schon gespielte Partien einer Serie, [Siege des ersten, Siege des zweiten]. reach(verein, runde) meldet, wer weiterkommt.
 */
export function playoffs(table, play, { byes, wins }, { score = () => [0, 0], reach = () => {} } = {}) {
  const seed = new Map(table.map((t, i) => [t, i]));
  const series = (a, b, need) => {
    let [x, y] = score(a, b);
    while (x < need && y < need) {
      const away = (x + y) % 2;
      const [h, w] = away ? play(b, a) : play(a, b);
      if (away ? w > h : h > w) x++; else y++;
    }
    return x === need ? a : b;
  };
  const round = (field, need) => {
    field.sort((a, b) => seed.get(a) - seed.get(b));
    return field.slice(0, field.length / 2).map((t, i) => series(t, field[field.length - 1 - i], need));
  };
  const size = 2 ** (wins.length - (byes ? 1 : 0));
  const first = byes ? [...table.slice(0, byes), ...round(table.slice(byes, 2 * size - byes), wins[0])] : table.slice(0, size);
  let field = first;
  const note = () => field.forEach((t) => stageOf[field.length] && reach(t, stageOf[field.length]));
  note();
  for (const need of wins.slice(byes ? 1 : 0)) { field = round(field, need); note(); }
  return field[0];
}

/** Siege je Serie aus den schon gespielten Playoffs. Zwei Vereine treffen sich je Saison höchstens in einer Serie. */
function seriesScore(league) {
  const won = new Map();
  for (const m of league.matches) {
    if (m.status !== 'final' || counts(m)) continue;
    const [w, l] = m.hs > m.as ? [m.home, m.away] : [m.away, m.home];
    won.set(`${w}/${l}`, (won.get(`${w}/${l}`) ?? 0) + 1);
  }
  return (a, b) => [won.get(`${a}/${b}`) ?? 0, won.get(`${b}/${a}`) ?? 0];
}

const EARLY = 5; // Spiele je Verein, vorher sagen die Ergebnisse zu wenig

/** Prognose für die App, oder nichts, solange oder sobald es nichts zu schätzen gibt. */
export function forecast(league, options) {
  const open = league.matches.some((m) => m.status !== 'final' && /spieltag/i.test(m.roundName ?? 'Spieltag'));
  const played = standings({ ...league, split: undefined }).map((r) => r.played);
  const rounds = league.split ? league.split.after + 2 * (league.split.size - 1) : 0;
  const least = Math.min(...played);
  if (least < EARLY) return undefined;
  if (!open && least >= rounds) {
    // Nach der Hauptrunde geht es nur weiter, bis ein Verein das Finale gewonnen hat.
    if (!league.playoffs) return undefined;
    const need = league.playoffs.wins.at(-1);
    const real = seriesScore(league);
    const finals = league.matches.filter((m) => /^finale/i.test(m.roundName ?? '') && m.status === 'final');
    if (finals.some((m) => Math.max(...real(m.home, m.away)) >= need)) return undefined;
  }
  const short = (x) => Math.round(x * 1e4) / 1e4;
  return Object.fromEntries(simulate(league, options).map((t) => [t.slug, {
    points: Math.round(t.points), ranks: t.ranks.map(short),
    ...(t.stages && Object.fromEntries(Object.entries(t.stages).map(([k, x]) => [k, short(x)]))),
  }]));
}

/** Chance des Heimteams bei `eh` und `ea` erwarteten Toren, Verlängerung eingerechnet. Dieselben Regeln wie play() oben, nur gerechnet. */
function homeWins(eh, ea, tie) {
  const top = 16;
  const row = (mean) => { const p = [Math.exp(-mean)]; for (let k = 1; k < top; k++) p.push((p[k - 1] * mean) / k); return p; };
  const h = row(eh), a = row(ea);
  let win = 0, level = 0;
  for (let x = 0; x < top; x++) for (let y = 0; y < top; y++) {
    const p = h[x] * a[y];
    const moved = Math.abs(x - y) === 1 ? tie : 0;
    if (x === y) level += p;
    else { level += p * moved; if (x > y) win += p * (1 - moved); }
  }
  return win + (level * eh) / (eh + ea);
}

/** Chance auf `need` Siege vor dem Gegner. Spiel 1, 3, 5 ... zu Hause. */
export function seriesWin(atHome, away, need) {
  const at = (x, y) => {
    if (x === need) return 1;
    if (y === need) return 0;
    const p = (x + y) % 2 ? away : atHome;
    return p * at(x + 1, y) + (1 - p) * at(x, y + 1);
  };
  return at(0, 0);
}

/** Grundlage für den Playoffbaum in der App: geschätzte Setzliste und Seriensieg-Chancen aller Paarungen. */
export function bracketOdds(league, chances, { draws = 150, model = MODEL[league.sport] } = {}) {
  const mean = (slug) => chances[slug].ranks.reduce((s, p, i) => s + p * i, 0);
  const order = league.teams.map((t) => t.slug).sort((a, b) => mean(a) - mean(b));
  const at = new Map(league.teams.map((t, i) => [t.slug, i]));
  const fit = strengths(league, league.matches.filter(counts), model);
  const normal = normals(random(league.season));
  const { byes, wins } = league.playoffs;
  const needs = [...new Set(wins)];
  const n = order.length;
  const odds = Object.fromEntries(needs.map((k) => [k, order.map(() => new Array(n).fill(0))]));
  for (let d = 0; d < draws; d++) {
    const [attack, defence] = ['attack', 'defence'].map((k) => order.map((s) => fit[k][at.get(s)] + normal() * fit.error[k][at.get(s)]));
    const home = (i, j) => homeWins(Math.exp(fit.home + attack[i] - defence[j]), Math.exp(fit.away + attack[j] - defence[i]), model.tie);
    const win = order.map((_, i) => order.map((_, j) => (i === j ? 0.5 : home(i, j))));
    for (const k of needs) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) odds[k][i][j] += seriesWin(win[i][j], 1 - win[j][i], k) / draws;
  }
  for (const k of needs) odds[k] = odds[k].map((r) => r.map((p) => Math.round(p * 1e3) / 1e3));
  return { order, byes, wins, odds };
}
