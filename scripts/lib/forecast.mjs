/**
 * Saisonprognose: Aus Vorsaison und Ergebnissen wird je Verein eine Stärke in Angriff und Abwehr geschätzt,
 * danach wird der Rest der Saison oft durchgespielt. Ausgegeben wird, wie oft ein Ziel erreicht wurde.
 *
 * Das Verfahren (Tore als Poisson-Verteilung mit Angriff, Abwehr und Heimvorteil, Maher 1982) ist üblich.
 * Die Stärken sind selbst nur geschätzt. Deshalb streuen sie in jedem Durchgang um ihre Unsicherheit,
 * sonst wären die Prognosen zu sicher. Prüfung an früheren Saisons: scripts/backtest.mjs.
 */
import { counts, standings } from '../../src/lib/table.ts';

/**
 * spread: wie weit ein Verein von seinem Startwert abweichen kann (logarithmisch).
 * drift: wie stark er sich bis zum Saisonende noch verändert.
 * tie: Anteil der knappen Siege, die in Wahrheit unentschieden nach regulärer Spielzeit stehen.
 * carry: Anteil der Stärke, der aus der Vorsaison bleibt. step: Abstand zur nächsten Spielklasse.
 * half: nach so vielen Tagen zählt ein Spiel nur noch halb.
 * xg: Gewicht der erwarteten Tore, wo es sie gibt. single: eine Stärke statt Angriff und Abwehr.
 * Gemeinsame Werte je Sportart, nicht je Liga: Sonst wären sie nur auf wenige Saisons abgestimmt.
 */
export const MODEL = {
  football: { spread: 0.15, drift: 0.1, tie: 0.07, carry: 0.7, step: 0.2, half: 240, single: true },
  hockey: { spread: 0.14, drift: 0.03, tie: 0.15, carry: 0.8, step: 0.08, xg: 0.5 },
};
/** Rückblick auf eine ganze Saison, daraus werden die Startwerte der nächsten. */
const REVIEW = { football: { spread: 0.25, drift: 0 }, hockey: { spread: 0.2, drift: 0, xg: 0.5 } };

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

/** Tore nach regulärer Spielzeit: Der Siegtreffer der Verlängerung zählt nicht zur Stärke. */
const regular = (m, hockey) => {
  const level = Math.min(m.hs, m.as);
  return hockey && m.decided ? [level, level] : [m.hs, m.as];
};

/** Wahrscheinlichste Stärken, zum Startwert gezogen, solange wenige Spiele vorliegen. */
export function strengths(league, matches, { spread, drift, half, xg = 0, single }, start = {}) {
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
  const first = (k) => Float64Array.from(league.teams, (t) => start[t.slug]?.[k] ?? 0);
  const attack0 = first(0), defence0 = first(1);
  const attack = attack0.slice(), defence = defence0.slice();
  const prior = 1 / spread ** 2;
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
      const up = scored[i] - toScore[i] - (attack[i] - attack0[i]) * prior;
      const down = toConcede[i] - conceded[i] - (defence[i] - defence0[i]) * prior;
      const both = (up + down) / (toScore[i] + toConcede[i] + 2 * prior);
      attack[i] += 0.5 * (single ? both : up / (toScore[i] + prior));
      defence[i] += 0.5 * (single ? both : down / (toConcede[i] + prior));
      error.attack[i] = Math.sqrt(1 / (toScore[i] + prior) + drift ** 2);
      error.defence[i] = Math.sqrt(1 / (toConcede[i] + prior) + drift ** 2);
    }
  }
  return { home, away, attack, defence, error };
}

/** Stärken am Ende einer Saison, zum Aufheben für die nächste: { verein: [Angriff, Abwehr] } */
export function review(league) {
  const fit = strengths(league, league.matches.filter(counts), REVIEW[league.sport]);
  const short = (x) => Math.round(x * 1e3) / 1e3;
  return Object.fromEntries(league.teams.map((t, i) => [t.slug, [short(fit.attack[i]), short(fit.defence[i])]]));
}

/**
 * Startwerte aus der Vorsaison. Auf- und Absteiger bringen ihre Stärke mit, verschoben um den Abstand der
 * Spielklassen (`ladder` und `level` in config/leagues.json). Unbekannte Aufsteiger beginnen etwas schwächer.
 * past: { liga: { verein: [Angriff, Abwehr] } } der Vorsaison
 */
export function startValues(league, past, leagues) {
  const { carry, step } = MODEL[league.sport];
  const me = leagues.find((l) => l.key === league.key);
  if (!past) return {};
  const out = {};
  for (const { slug } of league.teams) {
    const from = leagues.find((l) => past[l.key]?.[slug] && (l.key === league.key || (me?.ladder && l.ladder === me.ladder)));
    if (from) {
      const shift = from.key === league.key ? 0 : (me.level - from.level) * step;
      out[slug] = past[from.key][slug].map((x) => carry * x + shift);
    } else if (past[league.key] && !(me?.ladder && me.level === 1)) out[slug] = [-step / 2, -step / 2];
  }
  return out;
}

/**
 * Spielt die Saison `runs`-mal zu Ende. Ergebnis je Verein: Häufigkeit jedes Platzes,
 * mittlere Punktzahl und, in der DEL, Häufigkeit des Titels nach den Playoffs.
 */
export function simulate(league, { runs = 10000, model = MODEL[league.sport], seed = league.season, start } = {}) {
  const hockey = league.sport === 'hockey';
  const teams = league.teams.map((t) => t.slug);
  const at = new Map(teams.map((t, i) => [t, i]));
  const n = teams.length;
  const rand = random(seed);
  const done = league.matches.filter(counts);
  const split = league.split;
  const open = league.matches.filter((m) => m.status !== 'final' && /spieltag/i.test(m.roundName ?? 'Spieltag') && !(split && m.round > split.after));
  const left = open.map((m) => [at.get(m.home), at.get(m.away)]);
  const fit = strengths(league, done, model, start);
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

  let spare = null;
  const normal = () => {
    if (spare != null) { const x = spare; spare = null; return x; }
    const r = Math.sqrt(-2 * Math.log(1 - rand())), t = 2 * Math.PI * rand();
    spare = r * Math.sin(t);
    return r * Math.cos(t);
  };
  const poisson = (mean) => { const stop = Math.exp(-mean); let k = 0, p = rand(); while (p > stop) { k++; p *= rand(); } return k; };

  const attack = new Float64Array(n), defence = new Float64Array(n);
  const pts = new Int32Array(n), gf = new Int32Array(n), ga = new Int32Array(n);
  const play = (h, a) => {
    const eh = Math.exp(fit.home + attack[h] - defence[a]);
    const ea = Math.exp(fit.away + attack[a] - defence[h]);
    let x = poisson(eh), y = poisson(ea), extra = false;
    if (Math.abs(x - y) === 1 && rand() < model.tie) { if (x > y) x--; else y--; }
    if (x === y && hockey) { extra = true; if (rand() < eh / (eh + ea)) x++; else y++; }
    return [x, y, extra];
  };
  const score = (h, a) => {
    const [x, y, extra] = play(h, a);
    gf[h] += x; ga[h] += y; gf[a] += y; ga[a] += x;
    if (x === y) { pts[h]++; pts[a]++; }
    else { const [w, l] = x > y ? [h, a] : [a, h]; pts[w] += extra ? 2 : 3; if (extra) pts[l]++; }
  };
  const luck = new Float64Array(n);
  const order = (list) => list.sort((a, b) => pts[b] - pts[a] || gf[b] - ga[b] - gf[a] + ga[a] || gf[b] - gf[a] || luck[a] - luck[b]);
  const all = teams.map((_, i) => i);

  const ranks = teams.map(() => new Int32Array(n));
  const total = new Float64Array(n);
  const titles = new Int32Array(n);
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
    if (league.playoffs) titles[playoffs(final, play)]++;
  }
  return teams.map((slug, i) => ({
    slug, points: total[i] / runs, ranks: [...ranks[i]].map((x) => x / runs), title: (league.playoffs ? titles[i] : ranks[i][0]) / runs,
  }));
}

/**
 * Playoffs der DEL: 7 gegen 10 und 8 gegen 9 auf zwei Siege, ab dem Viertelfinale auf vier.
 * In jeder Runde trifft der Beste auf den Schlechtesten. Der Bessere beginnt zu Hause, dann im Wechsel.
 */
export function playoffs(table, play) {
  const series = (a, b, wins) => {
    let x = 0, y = 0;
    for (let g = 0; x < wins && y < wins; g++) {
      const [h, w] = g % 2 ? play(b, a) : play(a, b);
      if (g % 2 ? w > h : h > w) x++; else y++;
    }
    return x === wins ? a : b;
  };
  const seed = new Map(table.map((t, i) => [t, i]));
  let field = [...table.slice(0, 6), series(table[6], table[9], 2), series(table[7], table[8], 2)];
  while (field.length > 1) {
    field.sort((a, b) => seed.get(a) - seed.get(b));
    field = field.slice(0, field.length / 2).map((t, i) => series(t, field[field.length - 1 - i], 4));
  }
  return field[0];
}

const EARLY = 5; // Spiele je Verein, vorher sagen die Ergebnisse zu wenig

/** Prognose für die App, oder nichts, solange oder sobald es nichts zu schätzen gibt. */
export function forecast(league, options) {
  const open = league.matches.some((m) => m.status !== 'final' && /spieltag/i.test(m.roundName ?? 'Spieltag'));
  const played = standings({ ...league, split: undefined }).map((r) => r.played);
  const rounds = league.split ? league.split.after + 2 * (league.split.size - 1) : 0;
  if ((!open && Math.min(...played) >= rounds) || Math.min(...played) < EARLY) return undefined;
  const short = (x) => Math.round(x * 1e4) / 1e4;
  return Object.fromEntries(simulate(league, options).map((t) => [t.slug, {
    points: Math.round(t.points), ranks: t.ranks.map(short), title: league.playoffs ? short(t.title) : undefined,
  }]));
}
