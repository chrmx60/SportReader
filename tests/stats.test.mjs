import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALIE, SKATER, TEAM, cell, liveGoalies, processGame, sum, toGame } from '../scripts/lib/del.mjs';
import { isSlot, place, xg } from '../scripts/lib/xg.mjs';
import { ranking, show, SKATER as METRICS, teamMetrics } from '../src/lib/metrics.ts';
import { phase } from '../src/lib/phase.ts';
import { scheduleStrength, teamValues } from '../src/lib/teamstats.ts';

test('Schussort: beide Teams greifen auf dasselbe Tor an', () => {
  assert.deepEqual(place(80, 10, true), place(-80, -10, false));
  const near = place(80, 0, true), far = place(30, 60, true);
  assert.ok(xg(near) > 0.15 && xg(far) < 0.03);
  assert.ok(xg(near, { powerplay: true }) > xg(near));
  assert.ok(isSlot(near) && !isSlot(far));
  assert.ok(cell(place(100, 100, true)) <= 224 && cell(place(0, -100, true)) === 0);
});

/* Ein Spiel mit fünf gegen fünf, ein Tor Heim, ein Penaltyschießen-Sieg Heim. */
const stat = (o = {}) => ({ games: 1, positive: 0, negative: 0, penaltyMinutes: 0, shotsOnGoal: { home: 0, away: 0 }, shotsMissed: 0, shotsBlocked: 0, blockedShotsByPlayer: 0, faceoffsWin: 0, faceoffsLosses: 0, shifts: 1, timeOnIce: 1200, timeOnIcePP: 0, timeOnIceSH: 0, ...o });
const squad = (base) => [1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: base + i, position: i === 1 ? 'GK' : i < 4 ? 'DE' : 'FO', statistics: stat(i === 7 ? { timeOnIce: 0 } : {}) }));
const team = { ppCount: 0, ppGoals: 0, powerPlaySeconds: 0, shCount: 0, shGoals: 0, faceOffsWon: 0, penaltyMinutes: 0, shotsBlocked: 0 };
const shift = (id) => ({ player: { id }, startTime: { time: 0 }, endTime: { time: 600 } });
const ref = (playerId) => ({ playerId });
const game = {
  match: { home: { id: 1 }, guest: { id: 2 }, results: { score: { final: { score_home: 2, score_guest: 1 } } } },
  header: { numberOfViewers: 5000 },
  home: { players: squad(10), team }, guest: { players: squad(20), team },
  goalies: [{ playerId: 11, teamId: 1, timeOnIce: 3900, wonMatches: 1, lostMatches: 0, zeros: 0, saves: 9, goalsAgainst: 1 }, { playerId: 21, teamId: 2, timeOnIce: 3900, wonMatches: 0, lostMatches: 1, zeros: 0, saves: 9, goalsAgainst: 1 }],
  shifts: [12, 13, 14, 15, 16, 22, 23, 24, 25, 26].map(shift),
  shots: [{ team_id: 1, player_id: 14, match_shot_resutl_id: 4, coordinate_x: 80, coordinate_y: 0, time: 599 }, { team_id: 2, player_id: 24, match_shot_resutl_id: 3, coordinate_x: -40, coordinate_y: 0, time: 300 }],
  events: { 1: [
    { type: 'goalkeeperChange', time: 0, data: { team: 'home', player: ref(11) } }, { type: 'goalkeeperChange', time: 0, data: { team: 'visitor', player: ref(21) } },
    { type: 'goal', time: 602, data: { team: 'home', balance: 'EQ', en: false, scorer: ref(14), assistants: [ref(15), ref(12)] } },
    { type: 'goal', time: 2000, data: { team: 'visitor', balance: 'PP1', en: false, scorer: ref(24), assistants: [] } },
    { type: 'goal', time: 3900, data: { team: 'home', balance: 'GWS', shooting: true, scorer: ref(16), assistants: [] } },
  ] },
};
test('DEL-Spiel: Tore, Vorlagen und Werte bei 5 gegen 5', () => {
  const r = processGame(game);
  const p = r.home.players;
  assert.deepEqual([p[14].g, p[15].a1, p[12].a2, p[14].p5], [1, 1, 1, 1]);
  // Tor wird drei Sekunden nach dem Wechselende eingetragen und zählt trotzdem für die Reihe.
  assert.deepEqual([p[13].gf, p[13].cf, p[13].ca, p[13].toi5], [1, 1, 1, 600]);
  assert.equal(r.guest.players[24].ga, 1);
  assert.deepEqual([p[16].g, p[16].gwg], [1, 1]);
  assert.equal(r.home.team.gf1 + r.home.team.gf2 + r.home.team.gf3, 1);
  assert.equal(p[17], undefined); // ohne Eiszeit kein Einsatz
  assert.deepEqual(Object.keys(r.home.lines).sort(), ['12-13', '14-15-16']);
  assert.ok(r.guest.goalies[21].xga > 0.1 && r.home.goalies[11].xga === 0);
  assert.equal(r.guest.players[24].ppg, 1);
  // Spielseite: erwartete Tore steigen nur, das Penaltyschießen zählt nicht als Tor.
  assert.deepEqual([r.course.xg.home.length, r.course.xg.home[8], r.course.xg.home[9] > 0.1, r.course.xg.away.at(-1)], [60, 0, true, 0]);
  assert.deepEqual(r.course.goals.map((g) => [g.time, g.side, g.by.id, g.kind]), [[602, 'home', 14, null], [2000, 'away', 24, 'PP']]);
});
test('DEL-Spiel ohne Wechseldaten: 5 gegen 5 bleibt leer', () => {
  const r = processGame({ ...game, shifts: null });
  assert.equal(r.home.players[14].g, 1);
  assert.equal(r.home.players[14].toi5 + r.home.team.toi5 + r.home.team.cf5, 0);
});
const penalty = (side, from, to, o = {}) => ({ type: 'penalty', time: from, data: { team: side, duration: 120, codename: 'HOOK', shooting: false, disciplinedPlayer: { playerId: 14, name: 'A', surname: 'B' }, time: { from: { scoreboardTime: from }, to: { scoreboardTime: to } }, ...o } });
test('Spielseite: Drittel, Strafen und Nebensachen', () => {
  const raw = { ...game, header: { ...game.header, referees: { headReferee1: { name: 'Eins' } } }, events: { 1: [...game.events[1], penalty('home', 1300, 1420), { type: 'timeout', time: 3500, data: { team: 'visitor' } }, { type: 'goalkeeperChange', time: 3550, data: { team: 'visitor', player: null } }] } };
  const r = processGame(raw), file = toGame(raw, r);
  const parts = r.course.parts;
  assert.equal(parts.length >= 3, true);
  assert.deepEqual([parts[0].home.sog, parts[0].away.att, parts[0].home.blk, parts[1].home.sog], [1, 1, 1, 0]);
  assert.deepEqual(file.penalties.map((p) => [p.time, p.side, p.min, p.code]), [[1300, 'home', 2, 'HOOK']]);
  assert.deepEqual(file.more.map((e) => [e.kind, e.side]), [['timeout', 'away'], ['out', 'away']]);
  assert.deepEqual(file.staff.referees, ['Eins']);
  // Einzelne Schüsse dürfen nicht abgelegt werden.
  assert.equal(r.course.shots.length, 2);
  assert.ok(!JSON.stringify(file).includes('"shots"') && !('shots' in file));
});
test('Strafen: wer absitzt und wie der Penaltyschuss ausging', () => {
  const run = (events, shots = []) => toGame({ ...game, shots, events: { 1: events } }, processGame({ ...game, shots, events: { 1: events } })).penalties[0];
  const foul = penalty('home', 1967, 1967);
  const shot = (o) => ({ team_id: 2, player_id: 24, first_name: 'C', last_name: 'D', match_shot_resutl_id: 1, coordinate_x: -60, coordinate_y: 0, time: 1967, ...o });
  foul.data.shooting = true; foul.data.duration = 0;
  assert.equal(run([foul]).taken, null); // noch nicht ausgeführt
  assert.deepEqual(run([foul], [shot({ team_id: 1 }), shot()]).taken, { scored: false, by: 'C D' });
  assert.deepEqual(run([foul], [shot({ time: 2100 })]).taken, { scored: false, by: null });
  const goal = { type: 'goal', time: 1968, data: { team: 'visitor', balance: 'PS', scorer: { playerId: 24, name: 'E', surname: 'F' }, assistants: [] } };
  assert.deepEqual(run([foul, goal]).taken, { scored: true, by: 'E F' });
  const bench = penalty('home', 2000, 2120);
  bench.data.replacedPlayer = { playerId: 15, name: 'G', surname: 'H' };
  assert.equal(run([bench]).served, 'G H');
});
test('Laufendes Spiel: Abschnitt, Minute, Pause, Überzahl', () => {
  const start = (time) => ({ type: 'periodStart', time }), end = (time) => ({ type: 'periodEnd', time });
  const goal = (time, team) => ({ type: 'goal', time, data: { team, balance: 'EQ' } });
  const at = (events, shots = [], header = {}) => phase(events, header, shots);
  assert.equal(at({}).text, '');
  assert.equal(at({ 1: [start(0)] }).text, '1. Drittel, 1. Min.');
  assert.equal(at({ 1: [start(0), end(1200)] }).text, '1. Pause');
  const second = at({ 1: [start(0), end(1200)], 2: [start(1200), penalty('visitor', 1500, 1620)] }, [{ time: 1530 }]);
  assert.deepEqual([second.text, second.up], ['2. Drittel, 26. Min.', 'home']);
  assert.equal(at({ 2: [start(0), penalty('home', 1500, 1620), penalty('visitor', 1500, 1620)] }).up, null);
  const even = { 1: [start(0), end(1200)], 2: [start(1200), end(2400)], 3: [start(2400), end(3600)] };
  assert.equal(at(even).text, 'Pause');
  assert.equal(at(even).pause.next, 'Verlängerung folgt');
  const rest = at({ 1: [start(0), end(1200)] }, [{ time: 1195, real_date: '2027-01-02 19:32:00' }]);
  assert.equal(rest.pause.until, '2027-01-02T19:50:25.000Z');
  assert.equal(second.pause, null);
  const keeper = (time, player) => ({ type: 'goalkeeperChange', time, data: { team: 'visitor', player } });
  const late = { 3: [start(2400), keeper(0, ref(21)), keeper(3500, null)] };
  assert.equal(at(late).empty, 'away');
  assert.equal(at({ 3: [...late[3], keeper(3550, ref(21))] }).empty, null);
  assert.equal(at(late, [], { actualTimeName: 'Ende' }).empty, null);
  assert.equal(at({ ...even, 1: [start(0), goal(5, 'home'), end(1200)] }).text, 'Beendet');
  assert.equal(at({ ...even, overtime: [start(3600)] }, [{ time: 3700 }]).text, 'Verlängerung, 62. Min.');
});
test('Torhüter während des Spiels: gezählt aus Schüssen und Toren', () => {
  const rows = liveGoalies({ shots: [{ team_id: 2, match_shot_resutl_id: 1, time: 100 }, { team_id: 2, match_shot_resutl_id: 1, time: 200 }], events: { 1: [{ type: 'goalkeeperChange', time: 0, data: { team: 'home', player: { playerId: 11 } } }] }, home: 1, clock: 600 });
  assert.deepEqual([rows[0].playerId, rows[0].saves, rows[0].goalsAgainst, rows[0].timeOnIce], [11, 2, 0, 600]);
});
test('Zeilen addieren', () => assert.deepEqual(sum([[1, 0.1], [2, 0.2]]), [3, 0.3]));

test('Rangliste: Mindestspiele nur bei Quoten, kleinere Werte zuerst, gleicher Rang', () => {
  const e = (id, gp, g, pim) => ({ id, name: id, team: 'x', values: { ...Object.fromEntries(SKATER.map((c) => [c, 0])), gp, g, pim, toi: gp * 900 } });
  const list = [e('a', 20, 10, 4), e('b', 2, 2, 4), e('c', 20, 5, 0)];
  const by = (id) => METRICS.find((m) => m.id === id);
  assert.deepEqual(ranking(list, by('g')).map((r) => r.entity.id), ['a', 'c', 'b']);
  assert.deepEqual(ranking(list, by('ppg')).map((r) => r.entity.id), ['a', 'c']);
  assert.deepEqual(ranking(list, by('pim')).map((r) => r.rank), [1, 2, 2]);
});
test('Jeder Wert rechnet auch ohne Daten ohne NaN', () => {
  for (const m of METRICS) assert.ok(!/NaN|Infinity/.test(show(m, m.value(Object.fromEntries(SKATER.map((c) => [c, 0]))))), m.id);
  for (const m of teamMetrics('hockey')) assert.ok(!/NaN|Infinity/.test(show(m, m.value({ ...Object.fromEntries(TEAM.map((c) => [c, 0])), m: 0 }))), m.id);
  assert.ok(GOALIE.includes('xga'));
  assert.equal(show({ format: 's' }, -0.04), '0,0');
  assert.equal(show({ format: 't' }, 1019.6), '17:00');
});
test('Teamwerte aus Ergebnissen und Torfolge', () => {
  const goal = (side, minute, hs, as) => ({ side, minute, hs, as, name: 'N', note: null });
  const m = (home, away, hs, as, goals, status = 'final') => ({ home, away, hs, as, goals, status, decided: null, utc: '2026-10-01T18:00:00Z', roundName: '1. Spieltag' });
  const league = { sport: 'football', adjustments: {}, zones: [], teams: [{ slug: 'a', name: 'a' }, { slug: 'b', name: 'b' }], matches: [
    m('a', 'b', 2, 1, [goal('away', 10, 0, 1), goal('home', 50, 1, 1), goal('home', 80, 2, 1)]),
    m('b', 'a', 0, 0, []), m('b', 'a', null, null, [], 'scheduled') ] };
  const v = teamValues(league, 'a');
  assert.deepEqual([v.m, v.pts, v.behind, v.behindp, v.late, v.half2, v.clean], [2, 4, 1, 3, 1, 2, 1]);
  assert.equal(teamValues(league, 'a', 'away').m, 1);
  assert.equal(scheduleStrength(league, 'a'), 0.5);
});
