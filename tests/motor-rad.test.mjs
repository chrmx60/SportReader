import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seriesCalendar } from '../scripts/lib/calendar.mjs';
import { parse, placing, program, refine, report } from '../scripts/providers/motogp.mjs';
import { build, clock, title, wait, worlds } from '../scripts/providers/radsport.mjs';

const bikes = (cls, winner) => `
== ${cls}-Klasse ==
=== Rennergebnisse ===
{|
! # !! Datum !! Rennen !! Strecke !! Platz 1 !! Platz 2 !! Platz 3
|-
| 1 || 01.03. || {{THA|Großer Preis von Thailand (Motorrad)|GP von Thailand}} || [[x|Buriram]] || [[${winner}]] || [[Ai Ogura]] || [[Jorge Martín]]
|-
| 2 || 17.05. || {{ES-CT|Großer Preis von Katalonien (Motorrad)|GP von Katalonien}} || Montmeló || colspan="3" | ''abgesagt''
|-
| 3 || 31.05. || {{AUT|x|GP von Österreich}} || Spielberg || || ||
|}
=== Fahrerwertung ===
{|
! Pos. !! Fahrer !! Maschine !! {{THA|#}} !! {{ES-CT|#}} !! {{AUT|#}} !! Punkte
|-
| 1 || [[${winner}]] || Ducati || '''1'''<sup>2</sup> || <sup>1</sup> || || 62,5
|-
| 2 || [[Ai Ogura]] || Aprilia || 2<sup>1</sup> || <sup>2</sup> || || 50
|-
| 3 || [[Jorge Martín]] || Aprilia || 3<sup>3</sup> || <sup>3</sup> || || 50
|-
| 4 || [[Joan Mir]] || Honda || DNF || WD || || 1
|}`;

test('MotoGP: Plätze im Rennen und im Sprint', () => {
  assert.deepEqual(placing("'''1'''<sup>2</sup>"), { race: { pos: 1 }, sprint: { pos: 2 } });
  assert.deepEqual(placing('DNF<sup>DNF</sup>'), { race: { pos: null, value: 'Ausgefallen' }, sprint: { pos: null, value: 'Ausgefallen' } });
  assert.deepEqual(placing('WD'), { race: null, sprint: null });
});

test('MotoGP: Termine, Ergebnisse, Absage nach dem Sprint und Wertung', () => {
  const { events, details, rankings } = parse(bikes('MotoGP', 'Marc Márquez') + bikes('Moto2', 'Izan Guevara'), 2026);
  assert.deepEqual(events.map((e) => [e.id, e.name, e.start.slice(0, 10), e.cancelled, e.top?.[0]]), [
    ['2026-thailand', 'Thailand', '2026-02-27', undefined, 'Marc Márquez'], ['2026-katalonien', 'Katalonien', '2026-05-15', true, undefined], ['2026-oesterreich', 'Österreich', '2026-05-29', undefined, undefined]]);
  assert.deepEqual(details.get('2026-thailand').parts.map((p) => [p.name, p.rows.length]), [['Rennen', 4], ['Sprint', 3], ['Moto2', 4]]);
  assert.deepEqual(details.get('2026-katalonien').parts.map((p) => p.name), ['Sprint']);
  assert.ok(!details.has('2026-oesterreich'));
  assert.deepEqual(rankings[0].rows.map((r) => [r.rank, r.points]), [[1, 62.5], [2, 50], [2, 50], [4, 1]]);
});

test('MotoGP: Zeiten gelten nur mit demselben Podest', () => {
  const race = (winner) => `== Race ==
=== MotoGP ===
{|
! Pos. !! No. !! Rider !! Team !! Manufacturer !! Laps !! Time/Retired
|-
| 1 || 93 || {{flagicon|ESP}} [[${winner}]] || Ducati Lenovo || Ducati || 30 || 40:53.148
|-
| 2 || 79 || [[Ai Ogura]] || Trackhouse || Aprilia || 30 || +1.996
|-
| 3 || 89 || [[Jorge Martín]] || Aprilia Racing || Aprilia || 30 || +5.104
|-
| 4 || 1 || A || T || M || 30 || +6
|-
| 5 || 2 || B || T || M || 29 || +1 lap
|-
| 6 || 3 || C || T || M || 29 || +2 laps
|-
| Ret || 36 || Joan Mir || Honda HRC || Honda || 3 || Accident
|}`;
  const file = { parts: [{ name: 'Rennen', rows: [{ pos: 1, name: 'Marc Márquez' }, { pos: 2, name: 'Ai Ogura' }, { pos: 3, name: 'Jorge Martín' }] }] };
  const [part] = refine(file, report(race('Marc Marquez'))).parts;
  assert.deepEqual(part.rows[0], { pos: 1, name: 'Marc Márquez', sub: 'Ducati Lenovo', value: '40:53,148' });
  assert.deepEqual(part.rows.slice(4).map((r) => r.value), ['+1 Runde', '+2 Runden', 'Ausgefallen']);
  assert.equal(refine(file, report(race('Pedro Acosta'))).parts[0], file.parts[0]);
});

test('MotoGP: Programm erst, wenn die Uhrzeiten feststehen', () => {
  const e = { start: '2026-02-27T12:00:00Z', end: '2026-03-01T21:00:00Z' };
  const at = (strEvent, strTimestamp) => ({ strEvent, strTimestamp });
  assert.equal(program([at('Thailand GP', '2026-03-01T00:00:00')], e), null);
  assert.deepEqual(program([at('Thailand GP', '2026-03-01T08:00:00'), at('Thailand Practice', '2026-02-27T08:00:00'), at('Brazil GP', '2026-03-22T18:00:00')], e).map((s) => [s.name, s.start, !!s.main]), [['Training', '2026-02-27T08:00:00Z', false], ['Rennen', '2026-03-01T08:00:00Z', true]]);
});

test('Radsport: Stand während der Rundfahrt, danach der Endstand', () => {
  const place = (on, c, rank, who, more = {}) => ({ on, class: c, rank: String(rank), who, human: '1', iso: 'BE', ...more });
  const three = (on, c, names) => names.map((n, i) => place(on, c, i + 1, n, i ? { gap: String(i * 65) } : { time: '3725' }));
  const races = [{ id: 'Q1', name: 'Tour', group: 'Männer', year: 2026, tour: true, start: '2026-07-04T00:00:00Z', end: '2026-07-05T00:00:00Z' }];
  const stages = [{ id: 'S2', race: 'Q1', n: '2', day: '2026-07-05T00:00:00Z', km: '168.5', from: 'Pau', to: 'Foix', kind: 'Etappe/Flachetappe' }, { id: 'S1', race: 'Q1', n: '1', day: '2026-07-04T00:00:00Z' }];
  const team = ['Lidl-Trek/Saison 2026', 'B/Saison 2026', 'C/Saison 2026'].map((n, i) => ({ ...place('S1', 'P2417', i + 1, n), human: undefined, iso: undefined }));
  const first = [...team, ...three('S1', 'P2321', ['Anna A', 'Ben B', 'Carl C'])];
  const mid = build({ races, stages, places: first }, Date.parse('2026-07-04T20:00:00Z'));
  assert.equal(mid.events[0].top, undefined);
  assert.deepEqual(mid.events[0].sessions.map((s) => [s.name, s.sub, s.winner]), [['1. Etappe', undefined, 'Lidl-Trek'], ['2. Etappe', 'Pau – Foix, 168,5 km, flach', undefined]]);
  assert.deepEqual(mid.rankings.map((r) => [r.name, r.rows.map((x) => x.value)]), [['Tour', ['1:02:05', '+1:05', '+2:10']]]);
  const done = build({ races, stages, places: [...first, ...three('S2', 'P2417', ['Ben B', 'Anna A', 'Carl C']), ...three('Q1', 'P2321', ['Carl C', 'Ben B', 'Anna A'])] }, Date.parse('2026-07-06T08:00:00Z'));
  assert.deepEqual(done.events[0].top, ['Carl C', 'Ben B', 'Anna A']);
  assert.deepEqual(done.details.get('Q1').parts.map((p) => p.name), ['Gesamtwertung', '2. Etappe', '1. Etappe']);
  assert.match(seriesCalendar({ key: 'radsport', name: 'Radsport' }, done.events), /DTSTART;VALUE=DATE:20260704\r\nDTEND;VALUE=DATE:20260705/);
});

test('Radsport: Siege zählen Fahrer, nicht Mannschaften', () => {
  const races = ['A', 'B', 'C', 'D', 'E'].map((id, i) => ({ id, name: id, group: 'Frauen', year: 2026, tour: id !== 'E', day: `2026-03-0${i + 1}T00:00:00Z` }));
  const win = (on, who, human = '1') => [who, 'x', 'y'].map((w, i) => ({ on, class: 'P2321', rank: String(i + 1), who: w, iso: 'NL', human }));
  const { rankings } = build({ races, stages: [], places: [...win('A', 'Vos'), ...win('B', 'Wiebes'), ...win('C', 'Vos'), ...win('D', 'Kool'), ...win('E', 'Kool')] }, Date.parse('2026-04-01T00:00:00Z'));
  assert.deepEqual(rankings[0].rows.map((r) => [r.rank, r.name, r.points]), [[1, 'Vos', 2], [2, 'Kool', 1], [2, 'Wiebes', 1]]);
});

test('Radsport: Namen, Zeiten und Abstand der Abfragen', () => {
  assert.deepEqual(['2026 UAE Tour', 'Copenhagen Sprint 2026 (Frauen)', 'Copenhagen Sprint (2026)', 'E3 Harelbeke 2027'].map(title), ['UAE Tour', 'Copenhagen Sprint', 'Copenhagen Sprint', 'E3 Saxo Classic']);
  assert.deepEqual([266186, 65, 0].map(clock), ['73:56:26', '1:05', '0:00']);
  const s = { start: '2026-07-04T12:00:00Z', end: '2026-07-04T21:00:00Z' };
  const e = { start: s.start, end: '2026-07-26T21:00:00Z', sessions: [s] };
  const now = Date.parse('2026-07-04T17:00:00Z');
  assert.ok(wait([e], now) < wait([{ ...e, sessions: [{ ...s, winner: 'x' }] }], now));
});

test('Radsport: Weltmeisterschaft nur mit der Elite', () => {
  const { events, details } = worlds(`{|
| ''' Gastgeber'''
| {{CAN|Ziel=Montréal}}
|}
== Zeitplan ==
{|
! Datum !! Zeit !! Wettbewerb
|-
| Sonntag, 20. September || 15:00 || Einzelzeitfahren Frauen Elite
|-
| Montag, 21. September || 15:00 || Einzelzeitfahren Frauen U23
|-
| Dienstag, 22. September || || Mixed-Team-Staffel
|}
== Resultate ==
=== Mixed-Staffel ===
{|
! Platz !! Land !! Fahrer !! Fahrerinnen !! Zeit
|-
| 1 || {{ITA}} || [[A B]]<br/>[[C D]] || [[E F]] || 51:32 min
|-
| 2 || {{FRA}} || x || y || + 0:08 min
|-
| 3 || {{SUI}} || x || y || + 0:19 min
|}`, 2026);
  assert.deepEqual(events.map((e) => [e.id, e.what, e.start, e.place]), [['2026-wm-einzelzeitfahren-frauen', 'Einzelzeitfahren Frauen', '2026-09-20T13:00:00Z', 'Montréal'], ['2026-wm-mixed-staffel', 'Mixed-Staffel', '2026-09-22T12:00:00Z', 'Montréal']]);
  assert.deepEqual(details.get('2026-wm-mixed-staffel').parts[0].rows[0], { pos: 1, name: 'Italien', sub: 'A B, C D, E F', value: '51:32' });
});
