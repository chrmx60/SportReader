import test from 'node:test';
import assert from 'node:assert/strict';
import { bracketOdds, forecast, playoffs, seriesWin, simulate, strengths } from '../scripts/lib/forecast.mjs';
import { calendar } from '../scripts/lib/calendar.mjs';
import { bracket } from '../src/lib/bracket.ts';
import { markTentative } from '../scripts/lib/tentative.mjs';

const names = (n) => Array.from({ length: n }, (_, i) => ({ slug: `t${i}`, name: `Team ${i}`, short: `T${i}` }));
/** Doppelrunde, der Verein mit der kleineren Nummer gewinnt immer 2:0. */
function season(n, done, extra = {}) {
  const teams = names(n);
  const matches = [];
  for (const h of teams) for (const a of teams) if (h !== a) matches.push({ home: h.slug, away: a.slug });
  return { sport: 'football', season: 2026, adjustments: {}, teams, ...extra, matches: matches.map((m, i) => {
    const final = i % 10 < done * 10;
    const win = Number(m.home.slice(1)) < Number(m.away.slice(1));
    return { ...m, id: `x${i}`, round: 1 + (i % 22), roundName: '1. Spieltag', utc: '2026-10-01T18:00:00Z', goals: [], decided: null,
      status: final ? 'final' : 'scheduled', hs: final ? (win ? 2 : 0) : null, as: final ? (win ? 0 : 2) : null };
  }) };
}
const total = (list) => list.reduce((a, b) => a + b, 0);

test('Prognose: Plätze ergeben zusammen 100 %, der Stärkste liegt vorn, gleicher Stand gleiche Zahlen', () => {
  const league = season(12, 0.5);
  const r = simulate(league, { runs: 500 });
  for (const t of r) assert.ok(Math.abs(total(t.ranks) - 1) < 1e-9);
  for (let k = 0; k < 12; k++) assert.ok(Math.abs(total(r.map((t) => t.ranks[k])) - 1) < 1e-9);
  assert.ok(r[0].ranks[0] > 0.6 && r[11].ranks[0] === 0);
  assert.deepEqual(simulate(league, { runs: 500 }), r);
});
test('Prognose: Teilung in Österreich', () => {
  const split = { after: 22, size: 6 };
  // 22 Runden und danach zehn in der Gruppe: höchstens 32 Spiele
  const open = simulate(season(12, 0.5, { split }), { runs: 200 });
  assert.ok(open.every((t) => t.points <= 96));
  const fixed = season(12, 1, { split });
  const r = simulate(fixed, { runs: 200 });
  for (const t of r.slice(0, 6)) assert.ok(total(t.ranks.slice(6)) === 0);
  for (const t of r.slice(6)) assert.ok(total(t.ranks.slice(0, 6)) === 0);
  assert.ok(forecast(fixed, { runs: 50 }), 'nach der Teilung geht es weiter');
});
test('Prognose: nichts zu Saisonbeginn und nach dem letzten Spieltag', () => {
  assert.equal(forecast(season(12, 0), { runs: 10 }), undefined);
  assert.equal(forecast(season(12, 1), { runs: 10 }), undefined);
  assert.equal(forecast(season(12, 0.5), { runs: 10 }).t0.ranks.length, 12);
});
const DEL = { byes: 6, wins: [2, 4, 4, 4] };
test('Playoffs: Bester gegen Schlechtesten, wer immer gewinnt, holt den Titel', () => {
  const table = Array.from({ length: 14 }, (_, i) => i);
  const met = new Set();
  const strong = (h, a) => { met.add(`${Math.min(h, a)}-${Math.max(h, a)}`); return h < a ? [1, 0] : [0, 1]; };
  assert.equal(playoffs(table, strong, DEL), 0);
  assert.deepEqual([...met], ['6-9', '7-8', '0-7', '1-6', '2-5', '3-4', '0-3', '1-2', '0-1']);
  assert.equal(playoffs(table, (h, a) => (h > a ? [1, 0] : [0, 1]), DEL), 9);
});

const cal = (over) => calendar([{ name: 'Regionalliga Bayern', season: 2026, sport: 'football',
  teams: [{ slug: 'a', name: 'TSV A', short: 'A' }, { slug: 'b', name: 'SV B', short: 'B' }],
  matches: [{ id: 's1', round: 23, roundName: '23. Spieltag', utc: '2027-02-20T13:00:00Z', home: 'a', away: 'b', status: 'scheduled', venue: 'Stadion, Nord', ...over }] }],
{ slug: 'a', name: 'TSV A' });
test('Kalender enthält alle Wettbewerbe nach Datum', () => {
  const game = (id, utc) => ({ id, utc, home: 'a', away: 'b', status: 'scheduled', venue: null });
  const teams = [{ slug: 'a', name: 'A', short: 'A' }, { slug: 'b', name: 'B', short: 'B' }];
  const of = (name, ...matches) => ({ name, season: 2026, sport: 'football', teams, matches });
  const text = calendar([of('Liga', game('1', '2027-01-09T15:00:00Z'), game('3', '2027-02-09T15:00:00Z')), of('Europa League', game('2', '2027-01-20T20:00:00Z'))], teams[0]);
  assert.deepEqual([...text.matchAll(/UID:(\d)/g)].map((x) => x[1]), ['1', '2', '3']);
  assert.match(text, /DESCRIPTION:Europa League/);
});
test('Kalender: feste Zeit, offene Zeit, verlegt', () => {
  const fixed = cal({});
  assert.match(fixed, /DTSTART:20270220T130000Z\r\nDTEND:20270220T145000Z/);
  assert.match(fixed, /LOCATION:Stadion\\, Nord\r\n/);
  const open = cal({ tentative: true });
  assert.match(open, /DTSTART;VALUE=DATE:20270220\r\nDTEND;VALUE=DATE:20270221/);
  assert.match(open, /SUMMARY:A – B \(Uhrzeit offen\)/);
  assert.doesNotMatch(open, /T130000Z/);
  const moved = cal({ status: 'postponed' });
  assert.match(moved, /SUMMARY:Verlegt: A – B\r\n/);
  assert.doesNotMatch(moved, /T130000Z/);
  // dieselbe Kennung, damit sich der Eintrag verschiebt statt doppelt zu erscheinen
  for (const x of [fixed, open, moved]) assert.match(x, /UID:s1@sportreader/);
  assert.equal(cal({}), fixed);
  // Mitternacht in Deutschland zählt, nicht in UTC
  assert.match(cal({ tentative: true, utc: '2027-02-20T23:30:00Z' }), /DATE:20270221/);
});
test('Kalender: Zeilen höchstens 75 Byte', () => {
  for (const l of cal({ venue: 'Städtisches Stadion an der Grünwalder Straße, München-Giesing, Südkurve 🏟 Außenplatz' }).split('\r\n')) assert.ok(Buffer.byteLength(l) <= 75);
});
test('Österreich: Spieltage vor der Teilung sind nicht die letzten der Saison', () => {
  const round = Array.from({ length: 6 }, (_, i) => ({ id: i, round: 22, utc: '2027-02-27T16:00:00Z', status: 'scheduled' }));
  const now = Date.parse('2027-01-01T12:00:00Z');
  assert.ok(markTentative({ key: 'at1', sport: 'football', rounds: 32 }, round, now).every((m) => m.tentative));
  assert.ok(markTentative({ key: 'bl1', sport: 'football' }, round, now).every((m) => !m.tentative));
});

test('Stärken: erwartete Tore wirken', () => {
  const model = { spread: 0.15, drift: 0 };
  const league = season(12, 0.2);
  const done = league.matches.filter((x) => x.status === 'final');
  const plain = strengths(league, done, model).attack[11];
  // t11 verliert alles, hat aber die besseren Chancen
  const shots = done.map((x) => ({ ...x, xg: x.home === 't11' ? [5, 1] : x.away === 't11' ? [1, 5] : [2, 2] }));
  assert.ok(strengths(league, shots, { ...model, xg: 1 }).attack[11] > plain);
});

test('Playoffs: Runden, laufende Serie, ohne Freilos', () => {
  const league = { ...season(14, 1), sport: 'hockey', playoffs: DEL };
  const game = (home, away, hs, as, roundName = 'Viertelfinale') => ({ id: `${home}${away}${Math.random()}`, home, away, hs, as, roundName, status: 'final', utc: '2027-03-20T18:00:00Z', goals: [], decided: null });
  const sum = (r, k) => total(Object.values(r).map((t) => t[k]));
  const r = forecast(league, { runs: 400 });
  for (const [k, x] of [['quarter', 8], ['semi', 4], ['final', 2], ['title', 1]]) assert.ok(Math.abs(sum(r, k) - x) < 0.01, k);
  assert.equal(r.t0.quarter, 1);
  for (const t of Object.values(r)) assert.ok(t.quarter >= t.semi && t.semi >= t.final && t.final >= t.title);
  // t9 (Platz 10) wirft t6 raus und gewinnt danach viermal gegen t0: sicher im Halbfinale
  const won = [game('t6', 't9', 0, 1, 'Pre-Playoff'), game('t9', 't6', 1, 0, 'Pre-Playoff'), ...[1, 2, 3, 4].map(() => game('t0', 't9', 0, 1))];
  const now = forecast({ ...league, matches: [...league.matches, ...won] }, { runs: 400 });
  assert.equal(now.t9.semi, 1);
  assert.equal(now.t0.semi, 0);
  assert.equal(now.t6.quarter, 0);
  // Nach dem Finale ist Schluss
  const end = [1, 2, 3, 4].map(() => game('t0', 't1', 1, 0, 'Finale'));
  assert.equal(forecast({ ...league, matches: [...league.matches, ...end] }, { runs: 10 }), undefined);
  const seen = [];
  playoffs([0, 1, 2, 3], (h, a) => (h < a ? [1, 0] : [0, 1]), { byes: 0, wins: [3, 3] }, { reach: (t, k) => seen.push(`${k}${t}`) });
  assert.deepEqual(seen, ['semi0', 'semi1', 'semi2', 'semi3', 'final0', 'final1', 'title0']);
});

test('Playoffbaum: Favoriten, eigene Wahl mit Neusetzung, echter Serienstand', () => {
  assert.equal(seriesWin(0.5, 0.5, 4), 0.5);
  assert.ok(Math.abs(seriesWin(0.6, 0.6, 2) - 0.648) < 1e-9);
  const league = { ...season(14, 0.8), sport: 'hockey', playoffs: DEL };
  const tree = bracketOdds(league, forecast(league, { runs: 200 }), { draws: 20 });
  assert.equal(tree.order.length, 14);
  tree.order = names(14).map((t) => t.slug);
  tree.odds = { 2: names(14).map(() => Array(14).fill(0.7)), 4: names(14).map(() => Array(14).fill(0.7)) };
  const pairs = (r) => r.map((s) => `${s.a}-${s.b}`).sort();
  const plain = bracket(league, tree);
  assert.deepEqual(plain.map((r) => r.length), [2, 4, 2, 1]);
  assert.deepEqual(pairs(plain[1]), ['t0-t7', 't1-t6', 't2-t5', 't3-t4']);
  assert.equal(plain[3][0].winner, 't0');
  // t7 wirft den Ersten raus: Im Halbfinale spielt dann t1 gegen t7
  assert.deepEqual(pairs(bracket(league, tree, [[], ['t7']])[2]), ['t1-t7', 't2-t3']);
  // Nachbarn im Baum treffen aufeinander
  const r = bracket(league, tree, [['t9'], ['t5'], ['t5']]);
  for (let k = 1; k < 3; k++) r[k].forEach((s, i) => { const n = r[k + 1][i >> 1]; assert.ok([n.a, n.b].includes(s.winner)); });
  const games = [1, 2, 3, 4].map((i) => ({ home: 't7', away: 't0', hs: 2, as: 1, status: 'final', roundName: 'Viertelfinale', utc: `2027-03-2${i}T18:00:00Z` }));
  const real = bracket({ matches: games }, tree, [[], ['t0']])[1].find((s) => s.a === 't0');
  assert.deepEqual([real.score, real.done, real.winner], [[0, 4], true, 't7']);
});

test('Prognose Handball: zwei Punkte je Sieg, Ergebnisse nah an den echten', () => {
  const league = { ...season(12, 0.5), sport: 'handball' };
  league.matches = league.matches.map((m) => (m.status === 'final' ? { ...m, hs: m.hs + 29, as: m.as + 29 } : m));
  const r = simulate(league, { runs: 300 });
  // 132 Spiele, je zwei Punkte
  assert.ok(Math.abs(total(r.map((t) => t.points)) - 264) < 1e-6);
  assert.ok(r[0].ranks[0] > 0.6);
});

/** 16 Teams, zwei Conferences zu zwei Divisionen, t0 ist das beste. */
const split4 = (k) => ({ conferences: ['A', 'B'].map((name, c) => ({ name, divisions: [0, 1].map((d) => ({ name: `${name}${d}`, teams: Array.from({ length: k }, (_, i) => `t${4 * i + 2 * c + d}`) })) })) });
const sumOf = (r, k) => total(Object.values(r).map((t) => t[k]));

test('NFL: Division, sieben je Conference, laufende Playoffs', () => {
  const league = { ...season(16, 0.5, split4(4)), sport: 'american', spots: { division: 1, wild: 5 }, playoffs: { wins: [1] } };
  const r = forecast(league, { runs: 40 });
  for (const [k, x] of [['division', 4], ['playoffs', 14], ['quarter', 8], ['semi', 4], ['final', 2], ['title', 1]]) assert.ok(Math.abs(sumOf(r, k) - x) < 0.01, k);
  assert.equal(r.t0.ranks.length, 4);
  // Nach der Hauptrunde: t0 hat frei und verliert sein erstes Spiel
  const full = { ...season(16, 1, split4(4)), sport: 'american', spots: { division: 1, wild: 5 }, playoffs: { wins: [1] } };
  assert.equal(forecast(full, { runs: 20 }).t0.quarter, 1);
  const out = ['t1', 't4', 't5', 't8', 't9', 't12'].map((a) => ({ id: a, home: 't0', away: a, hs: 0, as: 9, roundName: 'Divisional', status: 'final', utc: '2027-01-20T18:00:00Z', goals: [], decided: null }));
  assert.equal(forecast({ ...full, matches: [...full.matches, ...out] }, { runs: 20 }).t0.semi, 0);
  const bowl = { ...out[0], away: 't2', roundName: 'Super Bowl' };
  assert.equal(forecast({ ...full, matches: [...full.matches, bowl] }, { runs: 5 }), undefined);
});

test('NHL: drei je Division und zwei Wild Cards', () => {
  const r = forecast({ ...season(24, 0.5, split4(6)), sport: 'hockey', spots: { division: 3, wild: 2 }, playoffs: { wins: [4] } }, { runs: 60 });
  for (const [k, x] of [['division', 4], ['playoffs', 16], ['quarter', 8], ['semi', 4], ['final', 2], ['title', 1]]) assert.ok(Math.abs(sumOf(r, k) - x) < 0.01, k);
  for (const t of Object.values(r)) assert.ok(t.playoffs >= t.quarter && t.quarter >= t.semi && t.final >= t.title);
});

test('Basketball: Play-in, kein Unentschieden, zwei Punkte je Sieg', () => {
  const r = forecast({ ...season(18, 1), sport: 'basketball', playoffs: { playin: 10, wins: [3, 3, 3] } }, { runs: 300 });
  assert.equal(r.t5.quarter, 1);
  assert.equal(r.t10.quarter, 0);
  assert.ok(r.t6.quarter > r.t9.quarter);
  for (const [k, x] of [['quarter', 8], ['semi', 4], ['final', 2], ['title', 1]]) assert.ok(Math.abs(sumOf(r, k) - x) < 0.01, k);
  assert.equal(r.t0.points, 68);
});

test('Europapokal: K.-o.-Runden nach der Setzliste, echte Paarungen gehen vor', () => {
  const teams = names(36);
  const duel = (h, a, hs, as, roundName) => ({ id: `${roundName}${h}${a}`, home: `t${h}`, away: `t${a}`, hs, as, roundName, status: hs == null ? 'scheduled' : 'final', utc: '2027-02-16T20:00:00Z', goals: [], decided: null });
  const league = { ...season(36, 1), teams, playoffs: { europe: true, wins: [1] } };
  const r = forecast(league, { runs: 300 });
  for (const [k, x] of [['eighth', 16], ['quarter', 8], ['semi', 4], ['final', 2], ['title', 1]]) assert.ok(Math.abs(sumOf(r, k) - x) < 0.02, k);
  assert.equal(r.t7.eighth, 1);
  assert.equal(r.t24.eighth, 0);
  // Play-offs: t23 wirft t8 raus (Gesamtergebnis), im Achtelfinale führt es nach dem Hinspiel 9:0 gegen t6
  const draw = [[8, 23], [9, 22], [10, 21], [11, 20], [12, 19], [13, 18], [14, 17], [15, 16]];
  const first = draw.flatMap(([a, b]) => [duel(b, a, a === 8 ? 5 : 0, 1, 'Play-offs'), duel(a, b, 1, 0, 'Play-offs')]);
  const now = forecast({ ...league, matches: [...league.matches, ...first, duel(23, 6, 9, 0, 'Achtelfinale Hinspiele')] }, { runs: 300 });
  assert.equal(now.t8.eighth, 0);
  assert.equal(now.t9.eighth, 1);
  assert.equal(now.t23.eighth, 1);
  assert.ok(Math.abs(sumOf(now, 'title') - 1) < 0.02);
  const end = duel(0, 1, 1, 1, 'Finale');
  assert.ok(forecast({ ...league, matches: [...league.matches, duel(0, 1, null, null, 'Finale')] }, { runs: 20 }));
  assert.equal(forecast({ ...league, matches: [...league.matches, { ...end, hs: 2 }] }, { runs: 20 }), undefined);
});
