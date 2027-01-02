import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { teams } from '../config/teams.mjs';
import { seriesCalendar } from '../scripts/lib/calendar.mjs';
import { clock, due, eventName, rows, sessionName, toEvents } from '../scripts/providers/openf1.mjs';
import { nation, tables } from '../scripts/lib/wikitable.mjs';
import { date, newest, parse, results, wait } from '../scripts/providers/wintersport.mjs';
import { seriesForecast } from '../scripts/lib/seriescast.mjs';
import { polish } from '../scripts/providers/wintersport.mjs';
import { surname } from '../src/lib/format.ts';
import { standings } from '../src/lib/table.ts';

const series = JSON.parse(readFileSync('config/series.json', 'utf8'));
const leagues = JSON.parse(readFileSync('config/leagues.json', 'utf8'));

test('Kürzel der Sportarten gleichen keinem Verein und keiner Adresse', () => {
  const taken = new Set([...teams.keys(), 'suche', 'spieler', 'fakten', 'sport']);
  for (const s of series) {
    assert.ok(!taken.has(s.key), s.key);
    assert.match(s.key, /^[a-z0-9-]+$/);
    assert.doesNotThrow(() => new RegExp(s.news.strong, 'iu'));
  }
  assert.equal(new Set(series.map((s) => s.key)).size, series.length);
  assert.equal(new Set(leagues.map((l) => l.key)).size, leagues.length);
});

test('Handball: zwei Punkte für einen Sieg, einer für ein Unentschieden', () => {
  const m = (home, away, hs, as) => ({ id: home + away, round: 1, roundName: '1. Spieltag', utc: '2026-09-01T18:00:00Z', home, away, status: 'final', hs, as, decided: null, goals: [] });
  const table = standings({ sport: 'handball', adjustments: {}, zones: [], teams: ['a', 'b', 'c'].map((slug) => ({ slug, name: slug })), matches: [m('a', 'b', 30, 28), m('b', 'c', 25, 25)] });
  assert.deepEqual(table.map((r) => [r.slug, r.points]), [['a', 2], ['c', 1], ['b', 1]]);
});

test('Formel 1: Namen und Zeiten', () => {
  assert.equal(eventName('Saudi Arabian Grand Prix'), 'Saudi-Arabien');
  assert.equal(eventName('Las Vegas Grand Prix'), 'Las Vegas');
  assert.equal(sessionName('Practice 2'), '2. Training');
  assert.equal(clock(5256.635), '1:27:36,635');
  assert.equal(clock(83.956), '1:23,956');
  assert.equal(clock(59.9996), '1:00,000');
});

const drivers = [{ driver_number: 1, first_name: 'Lando', last_name: 'Norris', team_name: 'McLaren' }, { driver_number: 3, first_name: 'Max', last_name: 'Verstappen' }];
test('Formel 1: Ergebniszeilen', () => {
  const race = rows([
    { position: null, driver_number: 9, dnf: true }, { position: 2, driver_number: 1, gap_to_leader: 1.6 }, { position: 1, driver_number: 3, duration: 5256.635, gap_to_leader: 0 }, { position: 3, driver_number: 4, gap_to_leader: '+2 LAPS' },
  ], drivers, 'Race');
  assert.deepEqual(race.map((r) => [r.pos, r.name, r.value]), [[1, 'Max Verstappen', '1:27:36,635'], [2, 'Lando Norris', '+1,600'], [3, 'Nr. 4', '+2 Runden'], [null, 'Nr. 9', 'Ausgefallen']]);
  // Im Qualifying gilt die Zeit des letzten Abschnitts, den jemand erreicht hat.
  assert.equal(rows([{ position: 12, driver_number: 1, duration: [85.1, 84.9, null] }], drivers, 'Qualifying')[0].value, '1:24,900');
});

const meeting = (over) => ({ meeting_key: 1, year: 2027, meeting_name: 'Bahrain Grand Prix', circuit_short_name: 'Sakhir', date_start: '2027-03-12T11:30:00+00:00', date_end: '2027-03-14T17:00:00+00:00', is_cancelled: false, ...over });
const session = (key, name, type, day) => ({ session_key: key, meeting_key: 1, session_name: name, session_type: type, date_start: `2027-03-${day}T15:00:00+00:00`, date_end: `2027-03-${day}T17:00:00+00:00` });
const sessions = [session(12, 'Race', 'Race', 14), session(10, 'Practice 1', 'Practice', 12), session(11, 'Qualifying', 'Qualifying', 13)];

test('Formel 1: fehlende Ergebnisse, Nachprüfung nach Strafen, keine Abfrage während der Sperre', () => {
  const events = toEvents([meeting()], sessions);
  const at = (s) => Date.parse(s);
  const keys = (checked, now) => due(events, checked, now).map((d) => d.s.key);
  assert.deepEqual(keys({}, at('2027-03-14T17:20:00Z')), [11]);
  assert.deepEqual(keys({}, at('2027-03-14T18:00:00Z')), [12, 11]);
  const done = { 11: at('2027-03-17T00:00:00Z'), 12: at('2027-03-14T18:00:00Z') };
  assert.deepEqual(keys(done, at('2027-03-14T20:00:00Z')), []);
  assert.deepEqual(keys(done, at('2027-03-15T08:00:00Z')), [12]);
  assert.deepEqual(due(toEvents([meeting({ is_cancelled: true })], sessions), {}, at('2027-04-01T00:00:00Z')), []);
});

test('Kalender einer Sportart: Sessions ohne Training, Termine ohne Uhrzeit ganztägig', () => {
  const cfg = { key: 'x', name: 'Formel 1' };
  const a = seriesCalendar(cfg, toEvents([meeting()], sessions));
  assert.equal(a.match(/BEGIN:VEVENT/g).length, 2);
  assert.match(a, /SUMMARY:Bahrain: Rennen/);
  assert.match(a, /DTSTART:20270314T150000Z/);
  assert.equal(new Set(a.match(/UID:.*/g)).size, 2);
  const b = seriesCalendar(cfg, [{ id: '9', season: 2027, name: 'Australian Open', start: '2027-01-17T12:00:00Z', end: '2027-01-31T12:00:00Z' }]);
  assert.match(b, /DTSTART;VALUE=DATE:20270117\r\nDTEND;VALUE=DATE:20270201/);
});

test('Wikitext-Tabellen: verbundene Zellen, Flaggen, Links und eingebettete Tabellen', () => {
  const text = `== Ergebnisse ==
{| class="wikitable"
! Datum
! Ort !! Sieger
|-
| 21.11.2026
| rowspan="2" style="x" | {{NOR|Ziel=Lillehammer}}
| {{AUT|Ziel=Stephan Embacher}}<ref>Beleg | mit Strich</ref>
|-
| 22.11.2026 || [[Domen Prevc|Prevc]]
|-
| colspan="3" | ''abgesagt''
|}
== Wertung ==
{|
|
{| class="wikitable"
|+Männer
| {{0}}1 || {{CHE|Ziel=Marco Odermatt}} || 684
|}
|}`;
  const [a, b] = tables(text);
  assert.equal(a.heading, 'Ergebnisse');
  assert.deepEqual(a.rows.map((r) => r.map((c) => c.text)), [['Datum', 'Ort', 'Sieger'], ['21.11.2026', 'Lillehammer', 'Stephan Embacher'], ['22.11.2026', 'Lillehammer', 'Prevc'], ['abgesagt', 'abgesagt', 'abgesagt']]);
  assert.equal(nation(a.rows[1][2].raw), 'AUT');
  assert.equal(b.caption, 'Männer');
  assert.deepEqual(b.rows[0].map((c) => c.text), ['1', 'Marco Odermatt', '684']);
});

const cup = `== Männer ==
=== Weltcup-Übersicht ===
{| class="wikitable"
! Datum !! Ort !! Schanze !! Bemerkung !! Sieger !! Zweiter !! Dritter !! Gelbes Trikot
|-
| 21.11.2026 || rowspan="2" | {{POL|Wisła (Stadt)|Wisła}} || rowspan="2" | [[Malinka]] HS134 || Nacht || {{AUT|Ziel=Jan Hörl}}<br />{{NOR|Ziel=Kristoffer Eriksen Sundal}} || {{AUT|Ziel=Jan Hörl}}<br />{{NOR|Ziel=Kristoffer Eriksen Sundal}} || {{DEU|Karl Geiger (Skispringer)|Karl Geiger}} ||
|-
| 22.11.2026 || Team || {{Staffel|{{AUT}}|[[Jan Hörl]]|[[Stefan Kraft]]}} || {{Staffel|{{JPN}}|[[Ren Nikaidō]]}} || {{Staffel|{{NOR}}|[[Marius Lindvik]]}} ||
|-
| 28.11.2026 || {{FIN|Ziel=Ruka}} || [[Ruka]] HS142 || Nacht || colspan="3" | ''Wegen Wind abgesagt'' ||
|-
| 29.11.2026 || {{FIN|Ziel=Ruka}} || [[Ruka]] HS142 || Nacht || || || ||
|}
=== Einzelergebnisse ===
{| class="wikitable"
! Rang !! Athlet !! Malinka !! Ruka !! Punkte
|-
| 1 || {{NOR|Ziel=Kristoffer Eriksen Sundal}} || '''1''' || || 100
|-
| 2 || {{AUT|Ziel=Jan Hörl}} || '''1''' || || 100
|-
| 3 || {{DEU|Karl Geiger (Skispringer)|Karl Geiger}} || 3 || || 60
|-
| 4 || {{JPN|Ziel=Ren Nikaidō}} || 4 || || 50
|}`;

test('Skispringen: Termine, geteilter Sieg, Team, Absage und die ganze Ergebnisliste', () => {
  const { events, details, rankings } = parse('skispringen', 2026, [cup, '', '', '']);
  assert.deepEqual(events.map((e) => [e.id, e.name, e.what]), [
    ['2026-wisla-einzel-maenner', 'Wisła', 'Einzel Männer'], ['2026-wisla-team-maenner', 'Wisła', 'Team Männer'],
    ['2026-ruka-einzel-maenner', 'Ruka', 'Einzel Männer'], ['2026-ruka-einzel-maenner-2', 'Ruka', 'Einzel Männer']]);
  assert.equal(events[0].place, 'Malinka HS 134');
  assert.equal(events[0].top[0], 'Hörl\u00a0/\u00a0Sundal');
  assert.deepEqual(details.get(events[0].id).parts[0].rows.map((r) => r.pos), [1, 1, 3, 4]);
  assert.deepEqual(details.get(events[1].id).parts[0].rows[0], { pos: 1, name: 'Österreich', sub: 'Jan Hörl, Stefan Kraft' });
  assert.ok(events[2].cancelled);
  assert.equal(events[3].top, undefined);
  assert.deepEqual(rankings.map((r) => [r.name, r.season, r.rows.map((x) => x.rank)]), [['Gesamtweltcup Männer', '2026/27', [1, 1, 3, 4]]]);
});

test('Wintersport: Datum, WM-Ergebnis und neuester Stand', () => {
  assert.equal(date('26. November 2026 (Do.)', 2026), '2026-11-26');
  assert.equal(date('Mi, 10. Februar', 2026), '2027-02-10');
  const [t] = tables(`{|
! Platz !! Sportler !! Zeit !! Schieß&shy;fehler
|-
| 1 || {{FRA|Ziel=Éric Perrot}} || 47:58,1 min || 0+1+0+0
|}`);
  assert.deepEqual(results(t), [{ pos: 1, name: 'Éric Perrot', sub: 'Frankreich, 1 Schießfehler', value: '47:58,1' }]);
  const old = [{ points: 100 }, { points: 80 }, { points: 1 }], fresh = [{ points: 200 }];
  assert.equal(newest([old, fresh, []]), fresh);
});

test('Wintersport: häufiger nachsehen, solange ein Ergebnis fehlt', () => {
  const e = { start: '2027-01-03T12:00:00Z' };
  const now = Date.parse('2027-01-03T16:00:00Z');
  assert.ok(wait([e], now) < wait([{ ...e, top: ['x'] }], now));
});

test('Nachname mit Zusatz und geteilter Sieg', () => {
  assert.deepEqual(['Max Verstappen', 'Franjo von Allmen', 'Anna Odine Strøm', 'Isaac Del Toro', 'USA', 'Hörl\u00a0/\u00a0Sundal'].map(surname), ['Verstappen', 'von Allmen', 'Strøm', 'Del Toro', 'USA', 'Hörl\u00a0/\u00a0Sundal']);
});

test('Skispringer: alle Plätze aus dem polnischen Artikel', () => {
  const names = ['A Eins', 'B Zwei', 'C Drei', 'D Vier'];
  const text = `== Statystyki indywidualne ==
{| class="wikitable"
! Zawodnik !! [[Plik:Flag of Norway.svg|15px|Lillehammer 21.11]] !! [[Plik:Flag of Finland.svg|15px|Ruka 28.11]]
|-
| colspan="3" | <big>{{reprezentacja|AUT|sn}}</big>
${[...names, ...Array.from({ length: 40 }, (_, i) => `X ${i}`)].map((n, i) => `|-\n| [[${n}]] || ${i < 4 ? (i ? i + 1 : "'''1'''") : 'q'} || –`).join('\n')}
|}`;
  const { lists } = polish(tables(text));
  assert.equal(lists.length, 1);
  assert.deepEqual(lists[0].map((r) => [r.pos, r.name, r.sub]), names.map((n, i) => [i + 1, n, 'Österreich']));
});

test('Weltcup-Prognose: Chancen ergeben zusammen eins und drei, der Beste liegt vorn, gleicher Stand gleiche Zahlen', () => {
  const names = Array.from({ length: 30 }, (_, i) => `Fahrer ${i}`);
  const events = Array.from({ length: 20 }, (_, i) => ({ id: `e${i}`, season: 2026, name: 'Ort', what: `${i % 2 ? 'Slalom' : 'Abfahrt'} Männer`, group: 'Männer', top: i < 10 ? names.slice(0, 3) : undefined }));
  const details = new Map(events.slice(0, 10).map((e) => [e.id, { parts: [{ rows: names.map((name, i) => ({ pos: i + 1, name })) }] }]));
  const rankings = ['Gesamtweltcup', 'Abfahrt', 'Slalom'].map((n) => ({ name: `${n} Männer`, rows: names.map((name, i) => ({ name, points: 300 - i * 10 })) }));
  const list = seriesForecast('skialpin', { events, rankings }, details, { runs: 300 });
  assert.deepEqual(list.map((f) => [f.name, f.left]), [['Gesamtweltcup Männer', 10], ['Abfahrt Männer', 5], ['Slalom Männer', 5]]);
  const sum = (i) => list[0].rows.reduce((s, r) => s + r.chances[i], 0);
  assert.ok(Math.abs(sum(0) - 1) < 0.02 && sum(1) > 2.9 && sum(1) < 3.01);
  assert.equal(list[0].rows[0].name, 'Fahrer 0');
  assert.deepEqual(seriesForecast('skialpin', { events, rankings }, details, { runs: 300 }), list);
  // Zu Saisonbeginn und nach dem letzten Rennen gibt es nichts zu schätzen.
  assert.deepEqual(seriesForecast('skialpin', { events: events.map((e, i) => (i < 4 ? e : { ...e, top: undefined })), rankings }, details), []);
  assert.deepEqual(seriesForecast('skialpin', { events: events.filter((e) => e.top), rankings }, details), []);
});

test('Prognose im Motorsport: nur die laufende Saison, Sprints zählen mit, nach dem letzten Rennen nichts', () => {
  const names = Array.from({ length: 20 }, (_, i) => `Fahrer ${i}`);
  const event = (season, i, done) => ({ id: `${season}-${i}`, season, name: `Rennen ${i}`, top: done ? names.slice(0, 3) : undefined });
  const events = [...Array.from({ length: 20 }, (_, i) => event(2026, i, true)), ...Array.from({ length: 20 }, (_, i) => event(2027, i, i < 8))];
  const rows = names.map((name, i) => ({ pos: i + 1, name }));
  const details = new Map(events.filter((e) => e.top).map((e) => [e.id, { parts: [{ name: 'Rennen', rows }, { name: 'Sprint', rows }, { name: 'Moto2', rows }] }]));
  const rankings = ['MotoGP', 'Moto2'].map((name) => ({ name, season: 2027, rows: names.map((n, i) => ({ name: n, points: 200 - 10 * i })) }));
  const list = seriesForecast('motogp', { events, rankings }, details, { runs: 200 });
  assert.deepEqual(list.map((f) => [f.name, f.left, f.goals.length]), [['MotoGP', 12, 2], ['Moto2', 12, 2]]);
  // 8 Rennen sind vorbei, 12 offen, dazu je ein Sprint: Mehr als 200 + 12 * 37 Punkte gibt es nicht.
  assert.ok(list[0].rows[0].points > list[1].rows[0].points && list[0].rows[0].points <= 644);
  assert.deepEqual(seriesForecast('motogp', { events: events.slice(0, 20).concat(events.slice(20).map((e) => ({ ...e, top: undefined }))), rankings: rankings.map((r) => ({ ...r, season: 2026 })) }, details), []);
});

test('Tennis: Chancen aus der Setzliste', async () => {
  const { drawOdds } = await import('../src/lib/drawodds.ts');
  const players = [1, 2, null, null, null].map((seed, i) => ({ name: `P${i}`, seed: seed ?? undefined }));
  const m = (a, b, win = null) => ({ p: [a, b], sets: [], win });
  // P0 hat ein Freilos, ein Platz ist noch offen
  const draw = { players, rounds: [{ name: 'Halbfinale', matches: [null, m(2, 3), m(4, -1), null] }, { name: 'Halbfinale', matches: [m(0, -1), m(-1, 1)] }, { name: 'Finale', matches: [m(-1, -1)] }] };
  const r = drawOdds(draw);
  assert.ok(r[0][2] > r[1][2] && r[1][2] > r[2][2]);
  assert.equal(r[2][0], 0.5);
  assert.ok(Math.abs(r[0][1] + r[2][1] + r[3][1] - 1) < 1e-9);
  draw.rounds[1].matches[0] = m(0, 3, 1);
  const later = drawOdds(draw);
  assert.equal(later[0][2], 0);
  assert.equal(later[3][1], 1);
});

test('DFB-Pokal: Chancen aus Liga und Spielklasse', async () => {
  const { pokalForecast } = await import('../scripts/lib/pokalcast.mjs');
  const league = (tier) => {
    const teams = Array.from({ length: 10 }, (_, i) => ({ slug: `${tier}${i}`, name: `${tier}${i}` }));
    return { sport: 'football', teams, matches: teams.flatMap((h, i) => teams.flatMap((a, j) => (i === j ? [] : [{ home: h.slug, away: a.slug, hs: i < j ? 2 : 0, as: i < j ? 0 : 1, status: 'final', roundName: '1. Spieltag', utc: '2026-10-01T18:00:00Z', goals: [] }]))) };
  };
  const leagues = [league('a'), league('b'), league('c')];
  const m = (home, away, hs, as, roundName = 'Viertelfinale') => ({ home, away, hs, as, roundName, status: hs == null ? 'scheduled' : 'final' });
  const cup = { season: 2026, matches: [m('a0', 'b9'), m('a5', 'a6'), m('c0', 'b1'), m('a1', 'c9', 0, 1)] };
  const [{ goals, rows }] = pokalForecast(cup, leagues, { runs: 2000 });
  const of = (s) => rows.find((r) => r.name === s);
  assert.deepEqual(goals, ['Halbf.', 'Finale', 'Titel']);
  assert.equal(rows[0].name, 'a0');
  assert.equal(of('c9').chances[0], 1);
  assert.equal(of('a1'), undefined);
  [4, 2, 1].forEach((n, k) => assert.ok(Math.abs(rows.reduce((s, r) => s + r.chances[k], 0) - n) < 0.01));
  assert.equal(pokalForecast({ ...cup, matches: [m('a0', 'x')] }, leagues), undefined);
  assert.equal(pokalForecast(cup, [null, null, null]), undefined);
});
