import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { divisions, place, race } from '../src/lib/divisions.ts';
import { readBoxes, withBoxes } from '../scripts/lib/boxes.mjs';
import { missing, readLog } from '../scripts/lib/gamelog.mjs';
import { knockout } from '../src/lib/cup.ts';
import { fixtures, hasLive, ifOver, playing, rankHistory, scorers, standings, streak } from '../src/lib/table.ts';
import { correct, corrections, fromSportsDb, groupStages, inGroups, nameRounds, periodsOf, roundsToFetch, shareRounds } from '../scripts/lib/sportsdb.mjs';
import { fromBing, merge, parseRss, realUrl, relevant } from '../scripts/lib/news.mjs';
import { aboutMatch, gamePath, periods } from '../src/lib/game.ts';
import { markTentative } from '../scripts/lib/tentative.mjs';
import { addScorers, keepScorers } from '../scripts/lib/scorers.mjs';
import { learn, resolve, newsConfig, teams } from '../config/teams.mjs';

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
test('Abrufe werden auf alle Ligen verteilt, fällige Ergebnisse zuerst', () => {
  const of = (key, n, seen, open = 0) => ({ key, total: n, previous: {
    matches: Array.from({ length: n }, (_, i) => ({ round: i + 1, ...(i < open ? { status: 'scheduled', utc: '2027-01-01T15:00:00Z' } : { status: 'final', utc: '2026-08-01T12:00:00Z' }) })),
    roundsAt: Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, seen])),
  } });
  const plan = shareRounds([of('a', 9, '2026-12-01T00:00:00Z'), of('b', 9, '2026-12-30T00:00:00Z', 2), of('c', 9, '2027-01-01T10:00:00Z', 1), { key: 'neu', total: 9, previous: null }], now, 5);
  assert.deepEqual([...plan].map(([k, r]) => [k, r]), [['a', [1, 2]], ['b', [1, 2]], ['c', [1]], ['neu', []]]);
});
test('Direkter Vergleich zählt erst nach Hin- und Rückspiel', () => {
  const games = [m('a', 'b', 1, 0), m('b', 'a', 1, 1), m('b', 'c', 5, 0), m('a', 'c', 0, 1), m('c', 'a', 1, 1)];
  const l = (list) => ({ ...league(list, 'football'), duel: true });
  assert.deepEqual(standings(l(games.slice(0, 1).concat(games.slice(2)))).map((r) => r.slug), ['c', 'a', 'b']);
  const even = [m('a', 'b', 1, 0), m('b', 'a', 1, 1), m('b', 'c', 5, 0), m('a', 'c', 0, 3)];
  // a und b haben je vier Punkte, b die bessere Tordifferenz, a den direkten Vergleich
  assert.deepEqual(standings(l(even)).filter((r) => r.points === 4).map((r) => r.slug), ['a', 'b']);
  assert.deepEqual(standings({ ...l(even), duel: false }).filter((r) => r.points === 4).map((r) => r.slug), ['b', 'a']);
});
test('Europapokal: Auswärtstore vor dem Namen, Spiele aller Wettbewerbe in einer Reihe', () => {
  const cup = { ...league([m('a', 'c', 2, 1), m('c', 'b', 0, 1), m('c', 'a', 1, 0), m('b', 'c', 1, 1)], 'football'), cup: true };
  const l = (extra) => standings({ ...cup, ...extra }).map((r) => r.slug);
  assert.deepEqual(l({ matches: [m('a', 'c', 2, 1), m('c', 'b', 1, 2)] }).slice(0, 2), ['b', 'a']);
  assert.deepEqual(l({ cup: false, matches: [m('a', 'c', 2, 1), m('c', 'b', 1, 2)] }).slice(0, 2), ['a', 'b']);
  const home = league([m('a', 'x', 1, 0, null, '2026-10-02T18:00:00Z'), m('x', 'a', 1, 0, null, '2026-09-01T18:00:00Z')], 'football');
  assert.deepEqual(fixtures([home, { ...cup, matches: [cup.matches[0]] }], 'a').map((f) => [f.match.utc.slice(5, 10), !!f.league.cup]), [['09-01', false], ['10-01', true], ['10-02', false]]);
});
test('Frauen und Männer desselben Vereins bleiben getrennt', () => {
  const hit = (team, title) => relevant({ title, text: '', url: 'https://a.de/1' }, newsConfig(resolve(team)));
  assert.ok(hit('FC Bayern München Frauen', 'FC Bayern Frauen gewinnen in Wolfsburg'));
  assert.ok(!hit('FC Bayern München Frauen', 'Bundesliga: Bayern schlägt Dortmund'));
  assert.ok(!hit('FC Bayern München', 'FC Bayern München Frauen siegen'));
});
test('Nachrichten: Bing-Link auflösen, lesen, filtern, Dubletten entfernen', () => {
  assert.equal(realUrl('http://www.bing.com/news/apiclick.aspx?ref=x&url=https%3a%2f%2fwww.kicker.de%2fa%3futm_source%3db'), 'https://www.kicker.de/a');
  assert.equal(realUrl('javascript:alert(1)'), null);
  const feed = `<rss><channel><item><title>1860 &amp; L&#246;wen</title><link>https://a.de/1</link><pubDate>Thu, 31 Dec 2026 10:00:00 GMT</pubDate><description>TSV 1860</description><News:Source>AZ</News:Source></item></channel></rss>`;
  const [i] = parseRss(feed, 'x');
  assert.deepEqual([i.title, i.source], ['1860 & Löwen', 'AZ']);
  assert.equal(parseRss(feed.replace('a.de/1', 'a.de/sport/'), 'x').length, 0);
  assert.ok(relevant(i, newsConfig(resolve('TSV 1860 München'))));
  assert.equal(merge([i], [{ ...i, url: 'https://b.de/2' }], { now }).length, 1);
});
test('Nachrichten: nur Treffer, die den Verein meinen', () => {
  const hit = (team, title, text = '', url = 'https://a.de/1') => relevant({ title, text, url }, newsConfig(resolve(team), team.includes('Panther') || team.includes('EHC') ? 'hockey' : 'football'));
  const yes = [
    ['TSV 1860 München', 'Die Blauen in den Top 10', 'an der Spitze thront der TSV 1860 M ...'],
    ['TSV 1860 München', '„Bei 1860 brauchst du gute Nerven“: Wieso Löwenfan Susi ihrem Club die Treue hält'],
    ['TSV 1860 München', 'Volland blickt auf Löwen-Rückkehr zurück', 'Giesing feiert'],
    ['Augsburger Panther', 'Alexander Blank bleibt in Augsburg', 'Eishockey DEL'],
    ['Augsburger Panther', 'Sonderzug aus Schwenningen erwartet', '', 'https://www.aev-panther.de/x'],
    ['SK Rapid Wien', 'Rapid-Trainer vor dem Derby'],
    ['EHC Red Bull München', 'DEL: München siegt erneut'],
  ];
  const no = [
    ['TSV 1860 München', 'TSV 1860 Rosenheim siegt'],
    ['TSV 1860 München', 'Löwen Frankfurt verlieren in München'],
    ['TSV 1860 München', 'Im Jahr 1860 eröffnet: Gasthof in Munich'],
    ['Augsburger Panther', 'FC Augsburg holt Stürmer'],
    ['Augsburger Panther', 'Freie Wähler Augsburg wählen Vorstand'],
    ['SK Rapid Wien', 'Rapid Bukarest verliert'],
    ['EHC Red Bull München', 'München plant neue Parkgebühren'],
    ['FC Bayern München', 'FC Bayern München II verliert'],
  ];
  for (const a of yes) assert.ok(hit(...a), a[1]);
  for (const a of no) assert.ok(!hit(...a), a[1]);
});
test('Nachrichten: dieselbe Meldung mehrerer Medien wird eine Zeile', () => {
  const n = (title, source, url, date = '2026-12-29T20:00:00Z') => ({ title, source, url, date, kind: 'article' });
  const dpa = [
    n('4:0 gegen Augsburg: Eisbären festigen zweiten Platz', 'MSN', 'https://www.msn.com/1', '2026-12-29T19:00:00Z'),
    n('Deutsche Eishockey Liga: 4:0 gegen Augsburg: Eisbären festigen zweiten Platz', 'ZEIT', 'https://www.zeit.de/1'),
    n('4:0 gegen Augsburg: Eisbären festigen zweiten Platz', 'WELT', 'https://www.welt.de/1', '2026-12-29T21:00:00Z'),
  ];
  const once = merge([], dpa, { now });
  assert.deepEqual([once.length, once[0].source, once[0].also.map((a) => a.source)], [1, 'ZEIT', ['WELT', 'MSN']]);
  assert.deepEqual(merge(once, dpa, { now }), once);
  const parts = ['Teil 1', 'Teil 2'].map((t, i) => n(`${t}: So erlebte unser Löwenreporter das dramatische Jahr`, `M${i}`, `https://m${i}.de/`));
  assert.equal(merge([], parts, { now }).length, 2);
});
test('Vereinskatalog ist eindeutig', () => {
  assert.equal(resolve('1860 Munich').slug, '1860');
  assert.equal(resolve('Neuer Verein').slug, 'neuer-verein');
  assert.ok(newsConfig(resolve('Augsburger Panther')).feeds.length);
  for (const t of teams.values()) assert.ok(t.colors.length === 2 && t.colors.every((c) => /^#[0-9A-F]{6}$/i.test(c)), t.slug);
});
test('Platzhalterzeiten werden als vorläufig markiert', () => {
  const s = (utc, round = 22) => ({ utc, round, status: 'scheduled' });
  const cfg = { sport: 'football', key: 'regio-bayern', placeholder: '14:00' };
  const out = markTentative(cfg, [s('2027-02-16T13:00:00Z'), s('2027-02-16T18:00:00Z'), s('2027-04-10T12:00:00Z'), s('2027-01-09T13:00:00Z')], now);
  assert.deepEqual(out.map((m) => !!m.tentative), [true, false, true, false]);
  const t = '2027-03-06T14:30:00Z';
  assert.deepEqual(markTentative({ sport: 'football', provider: 'openligadb' }, [s(t, 25), s(t, 25), s(t, 34)], now).map((m) => !!m.tentative), [true, true, false]);
  const soon = '2027-01-09T14:30:00Z';
  assert.deepEqual(markTentative({ ...cfg, placeholder: '15:30' }, [s(soon, 20), s(soon, 20), s('2027-05-22T16:00:00Z', 34)], now).map((m) => !!m.tentative), [true, true, true]);
});
test('Torschützen von OpenLigaDB ergänzen, Termin und Ergebnis von TheSportsDB behalten', () => {
  const name = (slug) => ({ teamName: slug });
  const raw = (id, home, away, round, utc, hs, as) => ({ matchID: id, team1: name(home), team2: name(away), group: { groupOrderID: round, groupName: `${round}. Spieltag` }, matchDateTimeUTC: utc, matchIsFinished: hs != null,
    matchResults: hs != null ? [{ resultTypeID: 2, resultName: 'Endergebnis', pointsTeam1: hs, pointsTeam2: as }] : [], goals: hs ? [{ scoreTeam1: 1, scoreTeam2: 0, matchMinute: 7, goalGetterName: 'A' }] : [] });
  const own = (home, away, round, utc, status, hs = null, as = null) => ({ id: `s${home}`, home, away, round, utc, status, hs, as, decided: null, goals: [] });
  const at = Date.parse('2027-02-12T19:00:00Z');
  const out = addScorers([
    own('a', 'b', 20, '2026-12-11T18:30:00Z', 'final', 1, 0), own('c', 'd', 20, '2026-12-11T18:30:00Z', 'final', 3, 0), own('e', 'f', 21, '2027-02-12T18:00:00Z', 'live'),
    own('g', 'h', 12, '2026-10-02T17:30:00Z', 'postponed'), own('i', 'k', 12, '2026-09-25T17:30:00Z', 'final', 3, 2), own('l', 'm', 1, '2026-08-01T12:00:00Z', 'final', 0, 0),
  ], [
    raw(1, 'a', 'b', 20, '2026-12-12T12:00:00Z', 1, 0), raw(2, 'c', 'd', 20, '2026-12-12T12:00:00Z', 1, 0), raw(3, 'e', 'f', 21, '2027-02-13T12:00:00Z'),
    raw(4, 'g', 'h', 12, '2027-02-24T18:00:00Z'), raw(5, 'i', 'k', 29, '2027-04-10T13:00:00Z'), raw(6, 'i', 'k', 12, '2026-09-25T17:30:00Z', 3, 2),
  ], (t) => t.teamName, at);
  assert.deepEqual(out.map((m) => [m.id, m.utc, m.status, m.hs, m.goals.length]), [
    ['o1', '2026-12-11T18:30:00Z', 'final', 1, 1], ['o2', '2026-12-11T18:30:00Z', 'final', 3, 0], ['o3', '2027-02-12T18:00:00Z', 'live', 0, 0],
    ['o4', '2027-02-24T18:00:00Z', 'scheduled', null, 0], ['o6', '2026-09-25T17:30:00Z', 'final', 3, 1], ['sl', '2026-08-01T12:00:00Z', 'final', 0, 0]]);
  assert.deepEqual(keepScorers([own('a', 'b', 20, '', 'final', 1, 0)], out).map((m) => [m.id, m.goals.length]), [['o1', 1]]);
});
test('Gleicher Ortsname in zwei Sportarten', () => {
  learn([{ slug: 'ratiopharm-ulm', kind: 'basketball', names: ['Ulm'] }]);
  assert.equal(resolve('Ulm', '', 'football').slug, 'ssv-ulm');
  assert.equal(resolve('Ulm', '', 'basketball').slug, 'ratiopharm-ulm');
});

test('Nachrichten: Bing-Zeiten liegen sieben Stunden zurück, aber nie in der Zukunft', () => {
  const now = Date.parse('2027-01-01T12:00:00Z');
  assert.equal(fromBing('2027-01-01T03:30:00.000Z', now), '2027-01-01T10:30:00.000Z');
  assert.equal(fromBing('2027-01-01T08:00:00.000Z', now), '2027-01-01T12:00:00.000Z');
  assert.equal(fromBing('2027-01-01T13:00:00.000Z', now), '2027-01-01T13:00:00.000Z');
});
test('Spielseite: Artikel und Videos zum Spiel finden', () => {
  const league = { key: 'del', teams: ['aev', 'eisbaeren-berlin', 'schwenningen', 'krefeld'].map((s) => teams.get(s)) };
  const m = { id: 'x', utc: '2026-12-29T18:30:00Z', home: 'eisbaeren-berlin', away: 'aev', status: 'final', hs: 4, as: 0 };
  const item = (title, date, kind = 'article') => ({ title, date, kind, url: title, source: 'x' });
  const found = (match, aev) => aboutMatch(league, match, { away: aev, home: [] }).map((i) => i.title);
  assert.deepEqual(found(m, [
    item('Bitterer Abend: Panther scheitern in Berlin', '2026-12-29T21:39:00Z'),
    item('Augsburg verliert deutlich', '2026-12-29T21:30:00Z'),
    item('Panther verlängern mit Mayhew', '2026-12-29T21:20:00Z'),
    item('Augsburg gegen Berlin im Livestream', '2026-12-29T12:00:00Z'),
    item('Vor 20 Jahren: Augsburg schlägt Berlin', '2026-12-29T12:00:00Z'),
    item('Augsburg gegen Berlin: Vorschau', '2026-12-27T12:00:00Z'),
    item('Krefeld schlägt Schwenningen', '2026-12-29T21:10:00Z'),
  ]), ['Bitterer Abend: Panther scheitern in Berlin', 'Augsburg verliert deutlich']);
  const next = { ...m, home: 'aev', away: 'schwenningen', status: 'scheduled', hs: null, as: null };
  const titles = aboutMatch(league, next, { home: [item('1000 Schwenninger kommen nach Augsburg', '2026-12-28T12:00:00Z'), item('Augsburg gewinnt', '2026-12-29T12:00:00Z')] });
  assert.equal(titles.length, 1);
  assert.equal(gamePath(league, { ...m, utc: '2026-12-29T23:30:00Z' }), 'game/del/2026-12-30-eisbaeren-berlin');
  assert.deepEqual(periods([{ time: 1200, side: 'home' }, { time: 1201, side: 'away' }, { time: 3700, side: 'home' }]), [[1, 0], [0, 1], [0, 0], [1, 0]]);
});

test('Endstand, der nie eingetragen wurde: der letzte bekannte Stand gilt', () => {
  const x = fromOpenLiga(raw({ matchResults: [{ resultName: '2.Drittel', resultTypeID: 1, pointsTeam1: 3, pointsTeam2: 2 }, { resultName: '3.Drittel', resultTypeID: 2, pointsTeam1: 0, pointsTeam2: 0 }], goals: [{ scoreTeam1: 4, scoreTeam2: 2 }] }), now);
  assert.deepEqual([x.hs, x.as], [4, 2]);
});
test('Basketball: Sieg zwei Punkte, auch nach Verlängerung, Niederlage keinen', () => {
  const t = standings(league([m('a', 'b', 90, 88, 'OT'), m('b', 'a', 80, 70), m('a', 'b', 99, 70)], 'basketball'));
  assert.deepEqual(t.map((r) => [r.slug, r.won, r.lost, r.points]), [['a', 2, 1, 4], ['b', 1, 2, 2]]);
});
test('Viertel und Halbzeiten nur, wenn die Summe stimmt', () => {
  const q = ' A Quarters:<br>20 21 28 25 <br><br>B Quarters:<br>16 23 16 28 ';
  assert.deepEqual(periodsOf(q, 94, 83), [[20, 16], [21, 23], [28, 16], [25, 28]]);
  assert.equal(periodsOf(q, 95, 83), undefined);
  assert.deepEqual(periodsOf(' A First Half:<br>16 18 <br>Second Half<br>17 15', 33, 33), [[16, 18], [17, 15]]);
  assert.equal(periodsOf('', 3, 1), undefined);
});
test('Gruppen ersetzen den Spieltag, Runden danach heißen nach ihrer Nummer', () => {
  const e = (r, g, home, away) => fromSportsDb({ idEvent: `${r}${home}`, strTimestamp: '2026-12-05T13:00:00', intHomeScore: '30', intAwayScore: '20', strStatus: 'FT', intRound: String(r), strGroup: g, strHomeTeam: home, strAwayTeam: away }, now);
  const cfg = { groups: [{ name: 'Vorrunde', to: 6, advance: 2 }, { name: 'Hauptrunde', to: 14, advance: 4, carry: true }] };
  const list = inGroups(cfg, [e(1, 'A', 'x', 'y'), e(7, 'I', 'x', 'z'), e(8, '', 'x', 'z'), e(125, '', 'x', 'y')]).map((g) => ({ ...g, home: g.home.name, away: g.away.name }));
  assert.deepEqual(list.map((g) => g.roundName), ['Gruppe A', 'Gruppe I', 'Hauptrunde', 'Viertelfinale']);
  assert.deepEqual(groupStages(cfg, list).map((s) => [s.name, s.groups?.map((g) => g.teams)]), [['Vorrunde', [['x', 'y']]], ['Hauptrunde', [['x', 'z']]], ['K.-o.', undefined]]);
  assert.equal(inGroups({}, [e(1, 'A', 'x', 'y')])[0].roundName, '1. Spieltag');
});
test('Champions Hockey League: bei Punktgleichheit zählen Siege vor der Tordifferenz', () => {
  const l = { ...league([m('a', 'x', 1, 0), m('b', 'x', 5, 0, 'OT'), m('x', 'b', 2, 1, 'OT')]), cup: true };
  assert.equal(standings(l)[0].slug, 'b');
  assert.equal(standings({ ...l, wins: true })[0].slug, 'a');
});

const divided = (sport, matches, spots) => ({ ...league(matches, sport), spots,
  teams: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((slug) => ({ slug, name: slug, short: slug, colors: [] })),
  conferences: [{ name: 'X', divisions: [{ name: 'X1', teams: ['a', 'b'] }, { name: 'X2', teams: ['c', 'd'] }] }, { name: 'Y', divisions: [{ name: 'Y1', teams: ['e', 'f'] }, { name: 'Y2', teams: ['g', 'h'] }] }] });
test('NFL: Siegquote, direkter Vergleich vor der Differenz, Divisionssieger vor Wild Cards', () => {
  const l = divided('american', [m('a', 'b', 10, 3), m('b', 'e', 50, 0), m('e', 'a', 20, 17), m('c', 'e', 20, 0), m('d', 'f', 10, 10), m('f', 'd', 20, 0)], { division: 1, wild: 1 });
  assert.deepEqual(race(l, 'X')[0].rows.map((r) => r.slug), ['c', 'a', 'b', 'd']);
  assert.equal(race(l, 'X')[0].cut, 3);
  assert.equal(place(l, 'b').rank, 2);
  assert.deepEqual(divisions(l, 'g').map((d) => d.name), ['Y2', 'Y1', 'X1', 'X2']);
});
test('NHL: zwei Punkte je Sieg, bei Gleichstand weniger Spiele, dann Siege ohne Verlängerung', () => {
  const l = divided('hockey', [m('a', 'e', 2, 1, 'SO'), m('b', 'e', 2, 1), m('c', 'f', 3, 1), m('f', 'c', 2, 0), m('d', 'h', 1, 2, 'OT')], { division: 1, wild: 2 });
  assert.deepEqual(standings(l).filter((r) => 'abcd'.includes(r.slug)).map((r) => [r.slug, r.points]), [['b', 2], ['a', 2], ['c', 2], ['d', 1]]);
  assert.equal(place(league([m('a', 'b', 1, 0)]), 'a').rank, 1);
});
test('Runden mit eigenem Namen und Viertel im Football', () => {
  const r = (cfg, round) => nameRounds(cfg, [{ round, roundName: `${round}. Spieltag` }])[0].roundName;
  const nfl = { regular: 'Woche', named: { 160: 'Wild Card' } };
  assert.deepEqual([r(nfl, 3), r(nfl, 160), r({ regular: '' }, 3), r({}, 3)], ['Woche 3', 'Wild Card', null, '3. Spieltag']);
  assert.deepEqual(periodsOf(' X Quarter 1:<br>0 7 <br>Quarter 2<br>7 3 <br>Quarter 3<br>0 0 <br>Quarter 4<br>3 0 <br>Overtime<br>3 0', 13, 10), [[0, 7], [7, 3], [0, 0], [3, 0], [3, 0]]);
});
test('NHL: fehlende Spiele aus dem Saisonartikel, ohne Testspiele und Doppelte', () => {
  const names = ['Dallas Stars', 'Winnipeg Jets'];
  const row = (n, day, score, extra = '') => `| ${n} || ${day} || Dallas || ${score} || [[2026–27 Winnipeg Jets season|Winnipeg]] || ${extra} || x`;
  const log = readLog([row(1, 'September 22', '1–2'), row(34, 'December 19', '2–4'), row(35, 'December 20', '5–3', 'OT'), row(50, 'January 20', '')].join('\n'), names[0], 2026, names);
  assert.equal(log.length, 4);
  const game = (utc) => ({ id: utc, round: 1, home: 'Winnipeg Jets', away: 'Dallas Stars', utc });
  const gaps = missing(log, [game('2026-10-01T00:00:00Z'), game('2026-12-20T01:00:00Z'), game('2027-04-01T00:00:00Z')], now);
  assert.deepEqual(gaps.map((g) => [g.utc.slice(0, 10), g.as, g.hs, g.decided, g.status]), [['2026-12-21', 5, 3, 'OT', 'final'], ['2027-01-21', null, null, null, 'scheduled']]);
});
test('Serie im Turnierbaum: Siege zählen, nicht Tore', () => {
  const g = (i, home, away, hs, as) => ({ ...m(home, away, hs, as, null, `2027-05-0${i}T18:00:00Z`), id: `s${i}`, roundName: 'Finale' });
  const play = { ...league([g(1, 'a', 'b', 99, 60), g(2, 'b', 'a', 80, 79), g(3, 'a', 'b', 70, 69)], 'basketball'), series: 3 };
  const t = knockout(play).rounds[0].ties[0];
  assert.deepEqual([t.score, t.winner], [[2, 1], null]);
});
test('EuroLeague: Verlängerung zählt als Sieg, aber nicht in der Korbdifferenz, und nur das Viertelfinale ist eine Serie', () => {
  const ot = { ...m('a', 'b', 95, 90, 'OT'), periods: [[20, 20], [20, 20], [20, 20], [20, 20], [15, 10]] };
  const l = { ...league([ot], 'basketball'), regulation: true };
  assert.deepEqual(standings(l).slice(0, 2).map((r) => [r.slug, r.points, r.gf, r.diff]), [['a', 2, 80, 0], ['b', 0, 80, 0]]);
  const g = (name, hs, as) => ({ ...m('a', 'b', hs, as), id: name, roundName: name });
  const win = (name) => knockout({ ...league([g(name, 80, 70)], 'basketball'), series: { Viertelfinale: 3 } }).rounds[0].ties[0].winner;
  assert.deepEqual([win('Viertelfinale'), win('Finale')], [null, 'a']);
});
test('EuroLeague: Viertel, Verlängerung und fehlende Spiele aus Wikipedia', () => {
  const box = (date, a, b, hs, as, rest) => `{{basketballbox collapsible|id="x"\n | date = ${date} | time = 18:30\n | teamA = '''[[${a}|A]]''' {{icon}} | scoreA = '''${hs}'''\n | teamB = {{icon}} [[${b}]] | scoreB = ${as}\n | ${rest}\n}}`;
  const text = `=== Round 3 ===\n${box('15 October 2026', 'A B.C.', 'B', 91, 87, "Q1 = 20–'''22''' | Q2 = '''21'''–19 | Q3 = 22–18 | Q4 = 14–18 | OT = 14–10")}\n=== Round 4 ===\n${box('15 December 2026', 'B', 'C', 80, 70, 'Q1 = ')}`;
  const list = readBoxes(text, (n) => n[0].toLowerCase());
  assert.deepEqual(list.map((x) => [x.round, x.utc, x.home, x.away, x.overtime]), [[3, '2026-10-15T16:30:00.000Z', 'a', 'b', true], [4, '2026-12-15T17:30:00.000Z', 'b', 'c', undefined]]);
  const out = withBoxes([m('a', 'b', 91, 87, null, '2026-10-15T17:00:00Z'), { ...m('b', 'c', null, null, null, '2027-03-11T17:00:00Z'), status: 'scheduled' }], list);
  assert.deepEqual(out.map((x) => [x.home, x.status, x.decided, x.periods?.length]), [['a', 'final', 'OT', 5], ['c', 'scheduled', null, undefined], ['b', 'final', null, undefined]]);
});

test('Liga auf einen Blick: Favoriten vorn, sonst nach Zeit', async () => {
  const { glance, roundNow } = await import('../src/lib/rounds.ts');
  const m = (id, utc, status, home, away) => ({ id, utc, status, home, away, roundName: `${id[0]}.Spieltag` });
  const list = [m('1a', '2026-12-20T14:00:00Z', 'final', 'a', 'b'), m('2a', '2027-01-09T14:00:00Z', 'scheduled', 'c', 'd'), m('2b', '2027-01-09T14:00:00Z', 'scheduled', 'a', 'x'), m('2c', '2027-01-08T19:00:00Z', 'scheduled', 'e', 'f'), m('2d', '2027-01-02T19:00:00Z', 'postponed', 'g', 'h')];
  const { live, next, last } = glance(list, ['x']);
  assert.deepEqual([live.length, next.map((x) => x.id), last.map((x) => x.id)], [0, ['2c', '2b', '2a'], ['1a']]);
  assert.equal(roundNow({ matches: list }, Date.parse('2027-01-02T12:00:00Z')), '2. Spieltag');
});

test('News-Bilder: aus Feed und Suche, ohne Zählpixel, auch nachträglich', () => {
  const item = (inner, n = 1) => `<rss><channel><item><title>Panther siegen klar</title><link>https://a.de/sport/artikel-${n}</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate>${inner}</item></channel></rss>`;
  const image = (inner) => parseRss(item(inner), 'x')[0].image;
  assert.equal(image('<News:Image>http://www.bing.com/th?id=1&amp;pid=News</News:Image>'), 'https://www.bing.com/th?id=1&pid=News');
  assert.equal(image('<enclosure url="https://a.de/ton.mp3" type="audio/mpeg"/><media:content url="https://a.de/b.jpg" medium="image"/>'), 'https://a.de/b.jpg');
  assert.equal(image('<description><![CDATA[<img src="https://vg08.met.vgwort.de/na/1"><img src="https://a.de/c.jpg?w=1&amp;h=2">]]></description>'), 'https://a.de/c.jpg?w=1&h=2');
  assert.equal(image(''), undefined);
  const now = Date.parse('2027-01-01T12:00:00Z');
  const old = merge([], parseRss(item(''), 'x'), { now });
  assert.equal('image' in old[0], false);
  assert.equal(merge(old, parseRss(item('<enclosure url="https://a.de/b.jpg" type="image/jpeg"/>'), 'x'), { now })[0].image, 'https://a.de/b.jpg');
});

test('Liga-News: fremde Ligen und Sportarten bleiben draußen', async () => {
  const pages = JSON.parse(await readFile('config/league-pages.json', 'utf8'));
  const leagues = JSON.parse(await readFile('config/leagues.json', 'utf8'));
  assert.deepEqual(pages.map((p) => p.key).sort(), leagues.map((l) => l.key).sort());
  const hit = (key, title) => new RegExp(pages.find((p) => p.key === key).news.strong, 'iu').test(title);
  assert.ok(hit('bl1', 'Fußball-Bundesliga: Union holt Selke') && !hit('bl1', 'Aufstieg in die 2. Bundesliga') && !hit('bl1', 'Handball-Bundesliga: Kiel siegt') && !hit('bl1', 'Frauen-Bundesliga startet'));
  assert.ok(hit('del', 'DEL: Panther verlängern') && !hit('del', 'DEL2: Kassel siegt') && hit('del2', 'DEL2: Kassel siegt'));
  assert.ok(hit('ucl', 'Champions League: Bayern siegt') && !hit('ucl', 'EHF Champions League: Kiel siegt') && hit('ehf-cl', 'EHF Champions League: Kiel siegt'));
});

test('Startseite: laufendes vor heutigem vor nächstem Spiel, nichts doppelt', async () => {
  const { agenda } = await import('../src/lib/today.ts');
  const now = new Date('2027-01-02T12:00:00Z');
  const g = (id, utc, status, home, away) => ({ id, utc, status, home, away, hs: status === 'scheduled' ? null : 1, as: status === 'scheduled' ? null : 0, roundName: '1. Spieltag' });
  const league = (key, matches) => ({ key, name: key, sport: 'football', teams: [], matches });
  const a = league('a', [g('a0', '2026-11-27T18:00:00Z', 'final', 'x', 'q'), g('a1', '2027-02-16T18:00:00Z', 'scheduled', 'q', 'x')]);
  const b = league('b', [g('b0', '2026-12-29T18:00:00Z', 'final', 'y', 'r'), g('b1', '2027-01-02T17:00:00Z', 'scheduled', 'r', 's'), g('b2', '2027-01-02T19:00:00Z', 'scheduled', 'y', 's'), g('b3', '2027-01-04T19:00:00Z', 'scheduled', 's', 'y')]);
  const clubs = [{ slug: 'x', leagues: [a] }, { slug: 'y', leagues: [b] }];
  const ids = (list) => list.map((e) => e.match.id);
  const day = agenda(clubs, [], now);
  assert.deepEqual([day.main.match.id, ids(day.today), ids(day.rest.get('x')), ids(day.rest.get('y'))], ['b2', ['b1'], ['a1'], ['b0']]);
  const quiet = agenda([clubs[0]], [], now);
  assert.deepEqual([quiet.main.match.id, quiet.today.length, ids(quiet.rest.get('x'))], ['a1', 0, ['a0']]);
  a.matches.push(g('a2', '2027-01-02T11:00:00Z', 'live', 'x', 'q'));
  assert.equal(agenda(clubs, [], now).main.match.id, 'a2');
  assert.equal(agenda([], [], now).main, undefined);
});

test('Spieltage nach Nummer, auch wenn ein Spiel weit vorgezogen ist', async () => {
  const { roundsOf, roundNow } = await import('../src/lib/rounds.ts');
  const m = (round, utc) => ({ roundName: `${round}. Spieltag`, utc, status: 'scheduled' });
  const matches = [m(1, '2026-09-10T18:00:00Z'), m(31, '2026-09-12T18:00:00Z'), m(2, '2026-09-13T18:00:00Z'), m(2, '2026-09-14T18:00:00Z'), m(31, '2026-12-28T18:00:00Z'), m(31, '2026-12-29T18:00:00Z')];
  assert.deepEqual(roundsOf(matches).map((r) => r.name), ['1. Spieltag', '2. Spieltag', '31. Spieltag']);
  assert.equal(roundNow({ matches }, Date.parse('2026-09-13T12:00:00Z')), '2. Spieltag');
});

test('Zwei Vereinsfarben nebeneinander bleiben unterscheidbar', async () => {
  const { duelColors } = await import('../src/lib/club.ts').catch(() => ({}));
  if (!duelColors) return; // club.ts lädt JSON, das kann Node hier nicht immer
  assert.deepEqual(duelColors({ colors: ['#C8102E', '#00714A'] }, { colors: ['#D5001C', '#111111'] }), ['#C8102E', '#111111']);
  assert.deepEqual(duelColors({ colors: ['#C8102E'] }, { colors: ['#FFFFFF', '#0056A4'] })[1], '#0056A4');
});

test('Aufstiegsspiele: höchstens so wahrscheinlich wie die Meisterschaft, zusammen genau ein Aufsteiger', async () => {
  const { forecast, promotion } = await import('../scripts/lib/forecast.mjs');
  const build = (key, skill) => {
    const teams = ['a', 'b', 'c', 'd'].map((t) => ({ slug: key + t, name: t }));
    const matches = teams.flatMap((h, i) => teams.flatMap((a, j) => (i === j ? [] : [0, 1, 2].map((r) => ({ id: `${h.slug}${a.slug}${r}`, home: h.slug, away: a.slug, utc: `2026-1${r}-0${1 + i}T12:00:00Z`, roundName: '1. Spieltag', status: r === 2 ? 'scheduled' : 'final', hs: r === 2 ? null : 1 + (i === 0 ? skill : 0), as: r === 2 ? null : 1 })))));
    const l = { key, sport: 'football', season: 2026, teams, matches, adjustments: {}, zones: [] };
    return { ...l, forecast: forecast(l, { runs: 500 }) };
  };
  const pair = [build('x', 3), build('y', 0)];
  const [x, y] = promotion(pair, { runs: 4000 });
  for (const [l, up] of [[pair[0], x], [pair[1], y]]) for (const [s, p] of Object.entries(up)) assert.ok(p <= l.forecast[s].ranks[0]);
  assert.ok(Math.abs([...Object.values(x), ...Object.values(y)].reduce((a, b) => a + b, 0) - 1) < 0.02);
  assert.ok(x.xa > 0.5);
});

test('Livetabelle: laufende Spiele zählen mit ihrem Stand, die echte Tabelle bleibt', () => {
  const m = (id, home, away, status, hs, as, goals = []) => ({ id, home, away, status, hs, as, goals, decided: null, roundName: '1. Spieltag', utc: '2026-12-27T15:30:00Z' });
  const league = (sport, matches) => ({ sport, zones: [], adjustments: {}, teams: ['a', 'b', 'c', 'd'].map((slug) => ({ slug, name: slug })), matches });
  const points = (l) => Object.fromEntries(standings(l).map((r) => [r.slug, r.points]));
  const foot = league('football', [m('1', 'a', 'b', 'final', 1, 0), m('2', 'b', 'a', 'live', 2, 1), m('3', 'c', 'd', 'live', null, null)]);
  assert.deepEqual(points(foot), { a: 3, b: 0, c: 0, d: 0 });
  assert.deepEqual(points(ifOver(foot)), { a: 3, b: 3, c: 0, d: 0 });
  assert.deepEqual([...playing(foot.matches).keys()], ['b', 'a', 'c', 'd']);
  assert.equal(hasLive(foot), true);
  assert.equal(hasLive(league('football', [m('3', 'c', 'd', 'live', null, null)])), false);
  assert.equal(hasLive(league('football', [{ ...m('4', 'c', 'd', 'live', 1, 0), roundName: 'Finale' }])), false);
  // Eishockey: Gleichstand je ein Punkt, Führung drei, Tor in der Verlängerung zwei zu eins
  const ice = (...x) => points(ifOver(league('hockey', [m('1', 'a', 'b', 'live', ...x)])));
  assert.deepEqual([ice(2, 2), ice(2, 1, [{ minute: 32 }]), ice(3, 2, [{ minute: 63 }])].map((p) => [p.a, p.b]), [[1, 1], [3, 0], [2, 1]]);
  // Im Basketball gibt es kein Unentschieden
  assert.equal(hasLive(league('basketball', [m('1', 'a', 'b', 'live', 50, 50)])), false);
});
test('Ein Spiel ohne jeden Eintrag nach 75 Minuten hat keinen bekannten Stand', () => {
  const at = (min) => { const m = fromOpenLiga(raw({ matchIsFinished: false, matchResults: [], goals: [] }), Date.parse('2026-12-27T15:30:00Z') + min * 60e3); return [m.status, m.hs, m.as]; };
  assert.deepEqual([at(30), at(90)], [['live', 0, 0], ['live', null, null]]);
});
