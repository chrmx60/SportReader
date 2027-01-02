/**
 * Saisonprognose: Aus den Ergebnissen der laufenden Saison wird je Verein eine Stärke in Angriff und Abwehr geschätzt,
 * danach wird der Rest der Saison oft durchgespielt. Ausgegeben wird, wie oft ein Ziel erreicht wurde.
 *
 * Das Verfahren (Tore als Poisson-Verteilung mit Angriff, Abwehr und Heimvorteil, Maher 1982) ist üblich.
 * Die Stärken sind selbst nur geschätzt. Deshalb streuen sie in jedem Durchgang um ihre Unsicherheit,
 * sonst wären die Prognosen zu sicher. Prüfung an früheren Saisons: scripts/backtest.mjs.
 */
import { race } from '../../src/lib/divisions.ts';
import { counts, isRegular, pointsFor, standings } from '../../src/lib/table.ts';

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
  nhl: { spread: 0.07, drift: 0.02, tie: 0.15 }, // Gehaltsgrenze und Draft halten die Liga enger zusammen als DEL und DEL2
  handball: { spread: 0.14, drift: 0.02, tie: 0, noise: 0.35, single: true },
  basketball: { spread: 0.08, drift: 0.02, tie: 0, noise: 1, single: true },
  american: { spread: 0.2, drift: 0.05, tie: 0, noise: 3.8, single: true },
};
export const modelOf = (league) => MODEL[league.sport === 'hockey' && league.conferences ? 'nhl' : league.sport];
/** Ohne Unentschieden: Steht es nach der regulären Spielzeit gleich, gewinnt einer in der Verlängerung. */
const EXTRA = ['hockey', 'basketball', 'american'];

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
export function simulate(league, { runs = 10000, model = modelOf(league), seed = league.season } = {}) {
  const hockey = league.sport === 'hockey';
  const teams = league.teams.map((t) => t.slug);
  const at = new Map(teams.map((t, i) => [t, i]));
  const n = teams.length;
  const rand = random(seed);
  const done = league.matches.filter(counts);
  const split = league.split;
  const open = league.matches.filter((m) => m.status !== 'final' && isRegular(m) && !(split && m.round > split.after));
  const left = open.map((m) => [at.get(m.home), at.get(m.away)]);
  const fit = strengths(league, done, model);
  const now = standings({ ...league, split: undefined });
  const clear = new Int32Array(n), cleared = teams.map((t) => now.find((r) => r.slug === t).won);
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
  const overtime = EXTRA.includes(league.sport);
  const win = pointsFor({ hs: 1, as: 0 }, 'home', league);

  const attack = new Float64Array(n), defence = new Float64Array(n);
  const pts = new Int32Array(n), gf = new Int32Array(n), ga = new Int32Array(n);
  const play = (h, a) => {
    const eh = Math.exp(fit.home + attack[h] - defence[a]);
    const ea = Math.exp(fit.away + attack[a] - defence[h]);
    let x = goals(eh), y = goals(ea), extra = false;
    if (Math.abs(x - y) === 1 && rand() < model.tie) { if (x > y) x--; else y--; }
    if (x === y && overtime) { extra = true; if (rand() < eh / (eh + ea)) x++; else y++; }
    return [x, y, extra];
  };
  const score = (h, a) => {
    const [x, y, extra] = play(h, a);
    gf[h] += x; ga[h] += y; gf[a] += y; ga[a] += x;
    if (x === y) { pts[h]++; pts[a]++; }
    else { const [w, l] = x > y ? [h, a] : [a, h]; pts[w] += extra ? 2 : win; if (extra && hockey) pts[l]++; if (!extra) clear[w]++; }
    return [x, y];
  };
  const results = [];
  const luck = new Float64Array(n);
  const order = (list) => list.sort((a, b) => pts[b] - pts[a] || gf[b] - ga[b] - gf[a] + ga[a] || gf[b] - gf[a] || luck[a] - luck[b]);
  const all = teams.map((_, i) => i);

  const ranks = teams.map(() => new Int32Array(n));
  const total = new Float64Array(n);
  const stages = league.playoffs ? teams.map(() => ({ ...(league.conferences && { division: 0, playoffs: 0 }), ...(league.playoffs.europe && { eighth: 0 }), quarter: 0, semi: 0, final: 0, title: 0 })) : null;
  const bracketed = league.conferences && divided(league, at);
  const ties = league.playoffs?.europe && europeanTies(league, at);
  const real = seriesScore(league);
  const live = { score: (a, b) => real(teams[a], teams[b]), reach: (i, stage) => stages[i][stage]++, better: (a, b) => (pts[a] - pts[b] || clear[a] - clear[b] || luck[b] - luck[a]) > 0 };
  for (let run = 0; run < runs; run++) {
    clear.set(cleared); pts.set(base.pts); gf.set(base.gf); ga.set(base.ga);
    for (let i = 0; i < n; i++) {
      attack[i] = fit.attack[i] + normal() * fit.error.attack[i];
      defence[i] = fit.defence[i] + normal() * fit.error.defence[i];
      luck[i] = rand();
    }
    left.forEach(([h, a], i) => { results[i] = score(h, a); });
    if (bracketed) {
      const games = league.sport === 'american' ? left.map(([h, a], i) => ({ ...open[i], status: 'final', hs: results[i][0], as: results[i][1] })) : null;
      const { places, seeds } = bracketed(games ? { ...league, matches: [...done, ...games] } : null, (list) => list.sort((a, b) => pts[b] - pts[a] || clear[b] - clear[a] || gf[b] - ga[b] - gf[a] + ga[a] || luck[a] - luck[b]));
      places.forEach((list) => list.forEach((i, r) => { ranks[i][r]++; total[i] += pts[i]; if (!r) stages[i].division++; }));
      seeds.forEach((list) => list.flat().forEach((i) => stages[i].playoffs++));
      (league.sport === 'american' ? nflPlayoffs : nhlPlayoffs)(seeds, play, league.playoffs, live);
      continue;
    }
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
    if (ties) europeanPlayoffs(final, play, ties, { reach: live.reach, rand });
    else if (stages) (league.playoffs.playin ? bblPlayoffs : playoffs)(final, play, league.playoffs, live);
  }
  return teams.map((slug, i) => ({
    slug, points: total[i] / runs, ranks: [...ranks[i]].slice(0, bracketed ? league.conferences[0].divisions[0].teams.length : n).map((x) => x / runs),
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

/** Serie auf `need` Siege, der Bessere beginnt zu Hause. Schon gespielte Partien zählen mit. */
function decide(a, b, need, play, score, order) {
  let [x, y] = score(a, b);
  while (x < need && y < need) {
    const away = order ? order[x + y] === 'a' : (x + y) % 2 === 1;
    const [h, w] = away ? play(b, a) : play(a, b);
    if (away ? w > h : h > w) x++; else y++;
  }
  return x === need ? a : b;
}
const NHL = 'hhaahah';

/** Basketball: Plätze 7 bis 10 spielen zwei Plätze aus, danach ein fester Baum. Der Erste trifft erst im Finale auf den Zweiten. */
export function bblPlayoffs(table, play, { playin, wins }, { score, reach }) {
  const one = (a, b) => decide(a, b, 1, play, score);
  const [a, b, c, d] = table.slice(playin - 4, playin);
  const seventh = one(a, b), eighth = one(seventh === a ? b : a, one(c, d));
  const seed = new Map([...table.slice(0, playin - 4), seventh, eighth].map((t, i) => [i + 1, t]));
  const at = new Map([...seed].map(([i, t]) => [t, i]));
  let field = [1, 8, 4, 5, 2, 7, 3, 6].map((i) => seed.get(i));
  field.forEach((t) => reach(t, 'quarter'));
  for (const need of wins) {
    field = field.flatMap((t, i) => (i % 2 ? [] : [decide(...[t, field[i + 1]].sort((x, y) => at.get(x) - at.get(y)), need, play, score)]));
    field.forEach((t) => reach(t, stageOf[field.length]));
  }
}

/**
 * NFL und NHL: Wer steht wo in seiner Division, und wer kommt je Conference in welcher Reihenfolge in die Playoffs?
 * In der NFL gelten die Regeln der App bei Gleichstand (src/lib/divisions.ts), dafür braucht es alle Spiele.
 */
function divided(league, at) {
  const { division, wild } = league.spots;
  const own = league.conferences.map((c) => c.divisions.map((d) => d.teams.map((t) => at.get(t))));
  return (played, sort) => {
    const places = [], seeds = [];
    league.conferences.forEach((c, k) => {
      if (played) {
        const order = race(played, c.name)[0].rows.map((r) => at.get(r.slug));
        for (const d of own[k]) places.push([...d].sort((a, b) => order.indexOf(a) - order.indexOf(b)));
        seeds.push(order.slice(0, c.divisions.length * division + wild));
      } else {
        const lists = own[k].map((d) => sort([...d]));
        places.push(...lists);
        const rest = sort(lists.flatMap((l) => l.slice(division)));
        // Der bessere Sieger einer Division spielt gegen die zweite Wild Card.
        const [first, second] = sort(lists.map((l) => l[0]));
        const of = (t) => lists.find((l) => l[0] === t);
        seeds.push([[...of(first).slice(0, division), rest[1]], [...of(second).slice(0, division), rest[0]]]);
      }
    });
    return { places, seeds };
  };
}
/** Ein Spiel je Runde beim Besseren, der Erste hat frei, danach trifft immer der Beste auf den Schlechtesten. Das Finale ist auf neutralem Platz. */
export function nflPlayoffs(seeds, play, _, { score, reach }) {
  const champions = seeds.map((seed) => {
    const round = (field) => { field.sort((a, b) => seed.indexOf(a) - seed.indexOf(b)); return field.slice(0, field.length / 2).map((t, i) => decide(t, field[field.length - 1 - i], 1, play, score)); };
    let field = [seed[0], ...round(seed.slice(1))];
    field.forEach((t) => reach(t, 'quarter'));
    field = round(field); field.forEach((t) => reach(t, 'semi'));
    return round(field)[0];
  });
  champions.forEach((t) => reach(t, 'final'));
  reach(decide(...champions, 1, play, score), 'title');
}
/** Je Division 1 gegen Wild Card und 2 gegen 3, danach ein fester Baum, immer vier Siege. Heimrecht hat, wer in der Hauptrunde besser war. */
export function nhlPlayoffs(seeds, play, { wins }, { score, reach, better }) {
  const need = wins[0];
  const win = (a, b) => decide(...(better(a, b) ? [a, b] : [b, a]), need, play, score, NHL);
  const champions = seeds.map((sides) => {
    const pair = sides.map(([a, b, c, w]) => [decide(a, w, need, play, score, NHL), decide(b, c, need, play, score, NHL)]);
    pair.flat().forEach((t) => reach(t, 'quarter'));
    const two = pair.map(([a, b]) => win(a, b));
    two.forEach((t) => reach(t, 'semi'));
    return win(two[0], two[1]);
  });
  champions.forEach((t) => reach(t, 'final'));
  reach(win(...champions), 'title');
}

const EUROPE = [[/play-?offs?|zwischenrunde/i, 0], [/achtelfinale/i, 1], [/viertelfinale/i, 2], [/halbfinale/i, 3], [/^(finale|endspiel)/i, 4]];
/** Schon ausgeloste Duelle der Europapokale je Runde, mit ihren Spielen. */
function europeanTies(league, at) {
  const rounds = EUROPE.map(() => new Map());
  for (const m of league.matches) {
    const k = isRegular(m) ? undefined : EUROPE.find(([re]) => re.test(m.roundName))?.[1];
    const [a, b] = [at.get(m.home), at.get(m.away)];
    if (k == null || a == null || b == null) continue;
    const key = [a, b].sort().join('/');
    if (!rounds[k].has(key)) rounds[k].set(key, { a, b, games: [] });
    rounds[k].get(key).games.push([a, b, m.status === 'final' ? [m.hs, m.as] : null]);
  }
  return rounds.map((r) => [...r.values()]);
}
/**
 * Champions, Europa und Conference League seit 2024: Platz 1 bis 8 direkt im Achtelfinale, 9 bis 24 in den Play-offs.
 * Die Setzliste legt den Baum bis auf die Seite fest (1/2, 3/4 und so weiter), die lost die Simulation jedes Mal neu.
 * Sobald eine Runde ausgelost ist, zählen ihre echten Paarungen. Hin- und Rückspiel, der Bessere zuletzt zu Hause, das Finale ist ein Spiel.
 */
export function europeanPlayoffs(table, play, real, { reach, rand }) {
  const rank = new Map(table.map((t, i) => [t, i + 1]));
  const coin = () => rand() < 0.5;
  const mixed = (a, b) => (coin() ? [a, b] : [b, a]);
  const winner = (a, b, k) => {
    const known = real[k].find((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a));
    const [low, high] = rank.get(a) > rank.get(b) ? [a, b] : [b, a];
    let games = known?.games ?? [];
    if (games.length < (k === 4 ? 1 : 2)) games = k === 4 ? [[...mixed(a, b), null]] : games.length ? [games[0], [games[0][1], games[0][0], null]] : [[low, high, null], [high, low, null]];
    let lead = 0;
    for (const [h, w, result] of games) { const [x, y] = result ?? play(h, w); lead += (x - y) * (h === a ? 1 : -1); }
    if (lead) return lead > 0 ? a : b;
    // Elfmeterschießen: Wer in der nächsten Runde steht, hat gewonnen.
    const next = (t) => real[k + 1]?.some((d) => d.a === t || d.b === t);
    return next(a) ? a : next(b) ? b : coin() ? a : b;
  };
  /** Echte Duelle, sobald die Runde vollständig ausgelost ist. */
  const drawn = (k, size) => (real[k].length === size ? real[k].map((t) => [t.a, t.b]) : null);
  const at = (i) => table[i - 1];
  // Play-offs: 9/10 gegen 23/24, 11/12 gegen 21/22, 13/14 gegen 19/20, 15/16 gegen 17/18
  const first = drawn(0, 8) ?? [0, 1, 2, 3].flatMap((i) => { const [x, y] = mixed(at(23 - 2 * i), at(24 - 2 * i)); return [[at(9 + 2 * i), x], [at(10 + 2 * i), y]]; });
  const through = first.map(([a, b]) => winner(a, b, 0));
  // 1/2 trifft auf 15 bis 18, 3/4 auf 13, 14, 19, 20, 5/6 auf 11, 12, 21, 22, 7/8 auf 9, 10, 23, 24
  const block = (t) => { const r = rank.get(t); return Math.floor(r <= 16 ? (r - 9) / 2 : (24 - r) / 2); };
  const eight = drawn(1, 8) ?? [1, 3, 5, 7].flatMap((s, i) => { const [x, y] = mixed(...through.filter((t) => block(t) === 3 - i)); return [[at(s), x], [at(s + 1), y]]; });
  eight.flat().forEach((t) => reach(t, 'eighth'));
  // Im Baum liegen 1/2 und 7/8 in einem Viertel, 3/4 und 5/6 im anderen.
  const seat = new Map();
  const won = eight.map(([a, b], i) => { const t = winner(a, b, 1); seat.set(t, Math.min(rank.get(a), rank.get(b)) <= 8 ? Math.floor((Math.min(rank.get(a), rank.get(b)) - 1) / 2) : i >> 1); return t; });
  won.forEach((t) => reach(t, 'quarter'));
  const of = (s) => mixed(...won.filter((t) => seat.get(t) === s));
  const fair = [0, 1, 2, 3].every((s) => won.filter((t) => seat.get(t) === s).length === 2);
  const [q, r] = fair ? [[of(0), of(3)], [of(1), of(2)]] : [[won.slice(0, 2), won.slice(2, 4)], [won.slice(4, 6), won.slice(6)]];
  const quarter = drawn(2, 4) ?? [0, 1].flatMap((i) => [[q[0][i], q[1][i]], [r[0][i], r[1][i]]]);
  const four = quarter.map(([a, b]) => winner(a, b, 2));
  four.forEach((t) => reach(t, 'semi'));
  const two = (drawn(3, 2) ?? [[four[0], four[1]], [four[2], four[3]]]).map(([a, b]) => winner(a, b, 3));
  two.forEach((t) => reach(t, 'final'));
  reach(winner(two[0], two[1], 4), 'title');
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

/**
 * Aufstiegsspiele zwischen den Meistern zweier Ligen, Hin- und Rückspiel. Ergebnis je Liga und Verein: Chance auf den Aufstieg.
 * Die Ligen spielen nie gegeneinander, deshalb gelten beide als gleich stark. Was zählt, ist, wie weit ein Meister über seiner Liga steht.
 */
export function promotion(leagues, { runs = 20000 } = {}) {
  const rand = random(leagues[0].season), normal = normals(rand);
  const poisson = (mean) => { const stop = Math.exp(-mean); let k = 0, p = rand(); while (p > stop) { k++; p *= rand(); } return k; };
  const sides = leagues.map((league) => {
    const fit = strengths(league, league.matches.filter(counts), modelOf(league));
    const list = league.teams.map((t, i) => ({ slug: t.slug, first: league.forecast[t.slug]?.ranks[0] ?? 0, attack: fit.attack[i], defence: fit.defence[i], ea: fit.error.attack[i], ed: fit.error.defence[i] })).filter((t) => t.first > 0);
    return { fit, list, up: {}, met: {} };
  });
  const [home, away] = ['home', 'away'].map((k) => (sides[0].fit[k] + sides[1].fit[k]) / 2);
  const champion = ({ list }) => {
    let p = rand() * list.reduce((n, t) => n + t.first, 0);
    const t = list.find((x) => (p -= x.first) <= 0) ?? list.at(-1);
    return { slug: t.slug, attack: t.attack + normal() * t.ea, defence: t.defence + normal() * t.ed };
  };
  for (let i = 0; i < runs; i++) {
    const [a, b] = sides.map(champion);
    const lead = poisson(Math.exp(home + a.attack - b.defence)) - poisson(Math.exp(away + b.attack - a.defence)) + poisson(Math.exp(away + a.attack - b.defence)) - poisson(Math.exp(home + b.attack - a.defence));
    const first = lead ? lead > 0 : rand() < 0.5;
    [a, b].forEach((t, k) => { sides[k].met[t.slug] = (sides[k].met[t.slug] ?? 0) + 1; if (first === !k) sides[k].up[t.slug] = (sides[k].up[t.slug] ?? 0) + 1; });
  }
  return sides.map(({ list, up, met }) => Object.fromEntries(list.map((t) => [t.slug, Math.round((t.first * (up[t.slug] ?? 0) / (met[t.slug] || 1)) * 1e4) / 1e4])));
}

/** Mit allen Regeln bei Gleichstand dauert ein Durchgang der NFL länger, dort reichen weniger. */
const RUNS = { american: 2000 };
const EARLY = 5; // Spiele je Verein, vorher sagen die Ergebnisse zu wenig

/** Prognose für die App, oder nichts, solange oder sobald es nichts zu schätzen gibt. */
export function forecast(league, options) {
  const open = league.matches.some((m) => m.status !== 'final' && isRegular(m));
  const played = standings({ ...league, split: undefined }).map((r) => r.played);
  const rounds = league.split ? league.split.after + 2 * (league.split.size - 1) : 0;
  const least = Math.min(...played);
  if (least < EARLY) return undefined;
  if (!open && least >= rounds) {
    // Nach der Hauptrunde geht es nur weiter, bis ein Verein das Finale gewonnen hat.
    if (!league.playoffs) return undefined;
    const need = league.playoffs.wins.at(-1);
    const real = seriesScore(league);
    const finals = league.matches.filter((m) => /^(finale|super bowl)/i.test(m.roundName ?? '') && m.status === 'final');
    if (finals.some((m) => Math.max(...real(m.home, m.away)) >= need)) return undefined;
  }
  const short = (x) => Math.round(x * 1e4) / 1e4;
  return Object.fromEntries(simulate(league, { runs: RUNS[league.sport], ...options }).map((t) => [t.slug, {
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
export function bracketOdds(league, chances, { draws = 150, model = modelOf(league) } = {}) {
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
