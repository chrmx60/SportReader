import test from 'node:test';
import assert from 'node:assert/strict';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { rankHistory, scorers, standings, streak } from '../src/lib/table.ts';
import { correct, corrections, fromSportsDb, roundsToFetch } from '../scripts/lib/sportsdb.mjs';
import { merge, parseRss, realUrl, relevant } from '../scripts/lib/news.mjs';
import { markTentative } from '../scripts/lib/tentative.mjs';
import { resolve, newsConfig, teams } from '../config/teams.mjs';

const now = Date.parse('2027-01-01T16:00:00Z');
const raw = (over = {}) => ({
  matchID: 1, matchDateTimeUTC: '2026-12-27T15:30:00Z', matchIsFinished: true,
  group: { groupOrderID: 30, groupName: '30. Spieltag' },
  team1: { teamName: 'Pinguins Bremerhaven' }, team2: { teamName: 'Iserlohn Roosters' },
  matchResults: [
    { resultName: '2.Drittel', resultTypeID: 1, pointsTeam1: 2, pointsTeam2: 0 },
    { resultName: '3.Drittel', resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 2 },
    { resultName: 'Overtime', resultTypeID: 4, pointsTeam1: 3, pointsTeam2: 2 },
  ],
  goals: [
    { scoreTeam1: 1, scoreTeam2: 0, goalGetterName: 'A ', matchMinute: 30 },
    { scoreTeam1: 2, scoreTeam2: 0, goalGetterName: 'B', matchMinute: 36 },
    { scoreTeam1: 2, scoreTeam2: 1, goalGetterName: 'C', matchMinute: 43 },
  ],
  ...over,
});
const league = (matches, sport = 'hockey', adjustments = {}) => ({
  sport, adjustments, zones: [], matches,
  teams: [...new Set(matches.flatMap((m) => [m.home, m.away]))].map((slug) => ({ slug, name: slug })),
});
const m = (home, away, hs, as, decided = null, utc = '2026-10-01T18:00:00Z') => ({ home, away, hs, as, decided, utc, status: 'final', roundName: '1. Spieltag', goals: [] });

test('Verlängerung: Endstand und Kennzeichen', () => {
  const x = fromOpenLiga(raw(), now);
  assert.deepEqual([x.status, x.hs, x.as, x.decided], ['final', 3, 2, 'OT']);
  assert.deepEqual(x.goals.map((g) => g.side), ['home', 'home', 'away']);
  assert.equal(x.goals[0].name, 'A');
});
test('Laufendes, künftiges und ausgefallenes Spiel', () => {
  const open = (t) => fromOpenLiga(raw({ matchIsFinished: false, matchResults: [], matchDateTimeUTC: t }), now);
  const live = open('2027-01-01T15:00:00Z');
  assert.deepEqual([live.status, live.hs, live.as], ['live', 2, 1]);
  assert.equal(open('2027-01-02T15:00:00Z').status, 'scheduled');
  assert.equal(open('2026-12-20T15:00:00Z').status, 'postponed');
});
test('Eishockey zählt 3/2/1/0', () => {
  const t = standings(league([m('a', 'b', 3, 2, 'OT'), m('b', 'a', 4, 1), m('a', 'b', 2, 1, 'SO')]));
  assert.deepEqual(t.map((r) => [r.slug, r.points, r.won, r.wonOT, r.lostOT, r.lost]), [['b', 5, 1, 0, 2, 0], ['a', 4, 0, 2, 0, 1]]);
});
test('Fußball zählt 3/1/0, Punktabzug wirkt nur in der Gesamttabelle', () => {
  const l = league([m('a', 'b', 1, 1), m('b', 'a', 0, 2)], 'football', { a: -1 });
  assert.equal(standings(l)[0].points, 3);
  assert.equal(standings(l, 'away').find((r) => r.slug === 'a').points, 3);
});
test('Ligateilung: obere Gruppe bleibt oben, Punkte bleiben ganz', () => {
  const first = [m('a', 'c', 1, 0), m('b', 'd', 1, 0), m('a', 'd', 1, 0), m('b', 'c', 1, 0)].map((x) => ({ ...x, round: 1 }));
  const later = [1, 2, 3].map((i) => ({ ...m('c', 'd', 3, 0, null, `2026-11-0${i}T18:00:00Z`), round: 2 }));
  const l = { ...league([...first, ...later], 'football'), split: { after: 1, size: 2 } };
  assert.deepEqual(standings(l).map((r) => [r.slug, r.points]), [['a', 6], ['b', 6], ['c', 9], ['d', 0]]);
  const open = { ...l, matches: [...first.slice(1), { ...first[0], status: 'scheduled' }, ...later] };
  assert.equal(standings(open)[0].slug, 'c');
});
test('Playoffs zählen nicht zur Tabelle', () => {
  assert.equal(standings(league([{ ...m('a', 'b', 1, 0), roundName: 'Viertelfinale' }]))[0].points, 0);
});
test('Platzverlauf, Serie, Torschützen', () => {
  const l = league([m('a', 'b', 0, 1, null, '2026-10-01T18:00:00Z'), m('b', 'a', 0, 5, null, '2026-10-08T18:00:00Z'), m('a', 'b', 2, 2, null, '2026-10-15T18:00:00Z')], 'football');
  assert.deepEqual(rankHistory(l, 'a').map((h) => h.rank), [2, 1, 1]);
  assert.deepEqual(streak(l, 'a'), { kind: 'ungeschlagen', count: 2 });
  const g = { ...fromOpenLiga(raw(), now), home: 'x', away: 'y' };
  assert.deepEqual(scorers(league([g]), 'x').map((s) => s.name), ['A', 'B']);
});
test('TheSportsDB: Status', () => {
  const e = (o) => fromSportsDb({ idEvent: '1', strTimestamp: '2026-12-05T13:00:00', intHomeScore: null, intRound: '22', strHomeTeam: 'x', strAwayTeam: 'y', ...o }, now);
  assert.deepEqual([e({ strStatus: 'FT', intHomeScore: '2', intAwayScore: '0' }).hs, e({ strStatus: 'FT', intHomeScore: '2', intAwayScore: '0' }).as], [2, 0]);
  assert.equal(e({ strStatus: 'PST' }).status, 'postponed');
  assert.equal(e({ strStatus: 'NS', strTimestamp: '2027-02-16T13:00:00' }).status, 'scheduled');
});
test('Abgebrochene Erfassung wird durch zweite Quelle ergänzt', () => {
  const a = { ...m('ing', 'iec', 3, 1), id: 'o1' };
  const fixes = corrections([a], [m('ing', 'iec', 4, 3, 'OT')]);
  assert.deepEqual(correct([a], fixes)[0], { ...a, hs: 4, as: 3, decided: 'OT' });
  assert.deepEqual(corrections([a], [m('ing', 'iec', 2, 1)]), {});
  assert.equal(correct([{ ...a, hs: 4, as: 3, decided: 'SO' }], fixes)[0].decided, 'SO');
});
test('Nur nötige Spieltage laden', () => {
  const matches = [{ round: 1, status: 'final', utc: '2026-08-01T12:00:00Z' }, { round: 2, status: 'scheduled', utc: '2027-01-01T15:00:00Z' }, { round: 3, status: 'scheduled', utc: '2027-02-01T15:00:00Z' }];
  const at = (a, b, c) => ({ matches, roundsAt: { 1: a, 2: b, 3: c } });
  const today = '2027-01-01T01:00:00Z';
  assert.deepEqual(roundsToFetch(at(today, today, today), 3, now), [2]);
  assert.deepEqual(roundsToFetch(at('2026-12-30T01:00:00Z', today, '2026-12-29T01:00:00Z'), 3, now), [2, 3, 1]);
  assert.deepEqual(roundsToFetch(at('2026-12-30T01:00:00Z', today, '2026-12-29T01:00:00Z'), 3, now, 2), [2, 3]);
  assert.deepEqual(roundsToFetch(null, 3, now), [1, 2, 3]);
});
test('Nachrichten: Bing-Link auflösen, lesen, filtern, Dubletten entfernen', () => {
  assert.equal(realUrl('http://www.bing.com/news/apiclick.aspx?ref=x&url=https%3a%2f%2fwww.kicker.de%2fa%3futm_source%3db'), 'https://www.kicker.de/a');
  assert.equal(realUrl('javascript:alert(1)'), null);
  const feed = `<rss><channel><item><title>1860 &amp; L&#246;wen</title><link>https://a.de/1</link><pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate><description>TSV 1860</description><News:Source>AZ</News:Source></item></channel></rss>`;
  const [i] = parseRss(feed, 'x');
  assert.deepEqual([i.title, i.source], ['1860 & Löwen', 'AZ']);
  assert.ok(relevant(i, 'TSV 1860'));
  assert.equal(merge([i], [{ ...i, url: 'https://b.de/2' }], { now }).length, 1);
});
test('Vereinskatalog ist eindeutig', () => {
  assert.equal(resolve('1860 Munich').slug, '1860');
  assert.equal(resolve('Neuer Verein').slug, 'neuer-verein');
  assert.ok(newsConfig(resolve('Augsburger Panther')).feeds.length);
  for (const t of teams.values()) assert.ok(t.colors.length === 2 && t.colors.every((c) => /^#[0-9A-F]{6}$/i.test(c)), t.slug);
});
test('Platzhalterzeiten werden als vorläufig markiert', () => {
  const s = (utc, round = 22) => ({ utc, round, status: 'scheduled' });
  const cfg = { sport: 'football', key: 'regio-bayern' };
  const out = markTentative(cfg, [s('2027-02-16T13:00:00Z'), s('2027-02-16T18:00:00Z'), s('2027-04-10T12:00:00Z'), s('2027-01-09T13:00:00Z')], now);
  assert.deepEqual(out.map((m) => !!m.tentative), [true, false, true, false]);
  const t = '2027-03-06T14:30:00Z';
  assert.deepEqual(markTentative({ sport: 'football', provider: 'openligadb' }, [s(t, 25), s(t, 25), s(t, 34)], now).map((m) => !!m.tentative), [true, true, false]);
});
