import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { teams } from '../config/teams.mjs';
import { seriesCalendar } from '../scripts/lib/calendar.mjs';
import { clock, due, eventName, rows, sessionName, toEvents } from '../scripts/providers/openf1.mjs';
import { nation, tables } from '../scripts/lib/wikitable.mjs';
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
