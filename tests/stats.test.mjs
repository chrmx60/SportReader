import test from 'node:test';
import assert from 'node:assert/strict';
import { GOALIE, SKATER, TEAM, cell, processGame, sum } from '../scripts/lib/del.mjs';
import { isSlot, place, xg } from '../scripts/lib/xg.mjs';
import { ranking, show, SKATER as METRICS, teamMetrics } from '../src/lib/metrics.ts';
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
