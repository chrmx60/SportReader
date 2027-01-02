import assert from 'node:assert/strict';
import { test } from 'node:test';
import { athleteNews } from '../scripts/lib/athlete-news.mjs';
import { collect, weight } from '../scripts/lib/athletes.mjs';
import { lookUp } from '../scripts/lib/people.mjs';
import { aheadOf, balanceOf, extraOf, outcomeOf, standingsOf } from '../src/lib/athlete.ts';
import { athleteSlug, isAthlete, isTeamwork, nameKey } from '../src/lib/athletes.ts';

const event = (id, name, day, more = {}) => ({ id, season: 2026, name, start: `${day}T12:00:00Z`, end: `${day}T21:00:00Z`, ...more });
const run = (field, key, events, files, rankings = []) => collect(field, [{ key, events, rankings, files: new Map(Object.entries(files)) }]);

test('Sportler: Kürzel passen in Auswahl, Teilen-Link und Zwischenstelle', () => {
  assert.equal(nameKey('Søren Wærenskjold'), 'soren-waerenskjold');
  assert.equal(athleteSlug('dp-world-tour', 'Rory McIlroy'), 'golf--rory-mcilroy');
  assert.equal(athleteSlug('darts-wm', 'Luke Littler'), undefined);
  assert.match(athleteSlug('atp', 'Novak Đoković'), /^[a-z0-9-]{1,60}$/);
  assert.ok(isAthlete('atp--jannik-sinner') && !isAthlete('regio-bayern'));
  for (const t of ['Teams', 'Nationen Männer', 'Mixed-Staffel', 'Teamwertung', 'Hersteller']) assert.ok(isTeamwork(t), t);
  for (const t of ['Fahrer', 'Gesamtweltcup Männer', 'Slalom Männer']) assert.ok(!isTeamwork(t), t);
});

test('Sportler: Rennen mit Qualifying, Ausfall und Podest ohne Liste', () => {
  const a = run('f1', 'f1', [event('1', 'Monza', '2026-09-06', { top: ['Max Verstappen'] }), event('2', 'Baku', '2026-09-20', { top: ['Kimi Antonelli', 'Max Verstappen'] })], {
    1: { parts: [{ name: 'Rennen', rows: [{ pos: 1, name: 'Max Verstappen', sub: 'Red Bull', value: '1:20' }, { pos: null, name: 'Lando Norris', sub: 'McLaren', value: 'Ausgefallen' }] }, { name: 'Qualifying', rows: [{ pos: 1, name: 'Lando Norris', sub: 'McLaren' }] }] },
  }, [{ name: 'Teams', season: 2026, rows: [{ rank: 1, name: 'Red Bull', points: 9 }] }]);
  assert.deepEqual(Object.keys(a).sort(), ['f1--kimi-antonelli', 'f1--lando-norris', 'f1--max-verstappen']);
  assert.deepEqual(a['f1--max-verstappen'].results.map((r) => [r.e.name, outcomeOf(r)]), [['Baku', '2.'], ['Monza', '1.']]);
  const [norris] = a['f1--lando-norris'].results;
  assert.deepEqual([outcomeOf(norris), extraOf(norris)], ['Ausgefallen', 'Qualifying 1.']);
  assert.deepEqual(balanceOf('f1--lando-norris', a['f1--lando-norris']).rows, [['Pole-Positions', '1']]);
});

test('Sportler: Staffel zählt für die Läufer, nicht für das Land', () => {
  const a = run('biathlon', 'biathlon', [event('s', 'Ruhpolding', '2026-12-01', { what: 'Staffel Frauen', top: ['Norwegen'] })], { s: { parts: [{ name: 'Ergebnis', rows: [{ pos: 1, name: 'Norwegen', sub: 'Maren Kirkeeide, Juni Arnekleiv' }] }] } });
  assert.deepEqual(Object.keys(a), ['biathlon--maren-kirkeeide', 'biathlon--juni-arnekleiv']);
  assert.equal(a['biathlon--juni-arnekleiv'].group, 'Frauen');
});

test('Sportler: Rundfahrt mit Etappensiegen, Mannschaften bleiben draußen', () => {
  const a = run('radsport', 'radsport', [event('t', 'Tour', '2026-07-26', { group: 'Männer', top: ['Tadej Pogačar'] })], { t: { parts: [
    { name: 'Gesamtwertung', rows: [{ pos: 1, name: 'Tadej Pogačar', sub: 'Slowenien', value: '73:00' }] }, { name: '2. Etappe', rows: [{ pos: 1, name: 'Tadej Pogačar', sub: 'Slowenien' }, { pos: 7, name: 'Mads Pedersen', sub: 'Dänemark' }] }, { name: '1. Etappe', rows: [{ pos: 1, name: 'Ineos Grenadiers' }] }] } });
  assert.deepEqual(Object.keys(a), ['radsport--tadej-pogacar', 'radsport--mads-pedersen']);
  const p = a['radsport--tadej-pogacar'];
  assert.equal(p.flag, 'si');
  assert.equal(extraOf(p.results[0]), '1 Etappensieg');
  assert.deepEqual(balanceOf('radsport--tadej-pogacar', p).rows, [['Siege', '2'], ['Davon Etappen', '1']]);
});

const draw = (win) => ({ players: [{ name: 'Jannik Sinner', flag: 'it' }, { name: 'Carlos Alcaraz', flag: 'es' }, { name: 'Ben Shelton' }, { name: 'Alex de Minaur' }], rounds: [
  { name: 'Halbfinale', matches: [{ p: [0, 2], sets: [[6, 3]], win: 0 }, { p: [3, 1], sets: [[6, 7, 4]], win: 1 }] }, { name: 'Finale', matches: [{ p: [0, 1], sets: win == null ? [] : [[4, 6]], win }] }] });
test('Sportler: Tennis mit Runde, Sätzen aus eigener Sicht und laufendem Turnier', () => {
  const e = event('2026-us-open', 'US Open', '2026-09-13', { level: 'Grand Slam' });
  const done = run('atp', 'atp', [{ ...e, top: ['Carlos Alcaraz', 'Jannik Sinner'] }], { '2026-us-open': { parts: [], draw: draw(1), finals: [{ name: 'Einzel', a: ['Carlos Alcaraz'], b: ['Jannik Sinner'], score: '6:4' }, { name: 'Doppel', a: ['Tim Pütz', 'Kevin Krawietz'], b: [], score: '6:4' }] } });
  assert.equal(done['atp--carlos-alcaraz'].results.length, 1);
  const alcaraz = done['atp--carlos-alcaraz'].results[0];
  assert.equal(outcomeOf(alcaraz), 'Titel');
  assert.deepEqual(alcaraz.m.map((m) => [m.o, m.s, m.w]), [['Jannik Sinner', [[6, 4]], true], ['Alex de Minaur', [[7, 6, 4]], true]]);
  assert.equal(outcomeOf(done['atp--jannik-sinner'].results[0]), 'Finale');
  assert.equal(outcomeOf(done['atp--ben-shelton'].results[0]), 'Halbfinale');
  assert.deepEqual(balanceOf('atp--jannik-sinner', done['atp--jannik-sinner']).rows, [['Verlorene Endspiele', '1'], ['Bei Grand Slams', '1 Sieg, 1 Niederlage']]);
  assert.deepEqual(balanceOf('atp--tim-putz', done['atp--tim-putz']).rows, [['Titel im Doppel', '1']]);

  const now = Date.parse('2026-09-13T10:00:00Z');
  const open = run('atp', 'atp', [e], { '2026-us-open': { parts: [], draw: draw(null) } });
  const series = [{ key: 'atp', events: [e, event('2027-ao', 'Australian Open', '2027-01-31', { level: 'Grand Slam' })], rankings: [] }];
  assert.ok(open['atp--jannik-sinner'].results[0].on);
  assert.equal(aheadOf('atp--jannik-sinner', open['atp--jannik-sinner'], series, now).title, 'Läuft gerade');
  // Ausgeschieden: nur das nächste große Turnier, ohne Startzusage
  const out = aheadOf('atp--ben-shelton', open['atp--ben-shelton'], [{ ...series[0], events: series[0].events.slice(1) }], now);
  assert.deepEqual([out.title, out.events[0].event.name], ['Nächstes großes Turnier', 'Australian Open']);
});

test('Sportler: ein Major in zwei Touren zählt einmal', () => {
  const e = event('2026-us-open', 'U.S. Open', '2026-06-21', { level: 'Major', top: ['Wyndham Clark'] });
  const files = new Map([['2026-us-open', { parts: [{ name: 'Endstand', rows: [{ pos: 1, name: 'Wyndham Clark', sub: 'USA, 64, 69', value: '−4' }] }, { name: 'Nach Runde 1', rows: [{ pos: 5, name: 'Wyndham Clark', sub: 'USA, 64' }] }] }]]);
  const a = collect('golf', ['pga-tour', 'dp-world-tour'].map((key) => ({ key, events: [e], rankings: [], files })));
  assert.equal(a['golf--wyndham-clark'].results.length, 1);
  assert.equal(a['golf--wyndham-clark'].sub, 'USA');
});

test('Sportler: Wertungen, Reihenfolge der Suche', () => {
  const s = { key: 'skialpin', events: [], rankings: [{ name: 'Slalom Männer', season: '2026/27', rows: [{ rank: 2, name: 'Clément Noël', sub: 'Frankreich', points: 234 }] }, { name: 'Nationen', season: '2026/27', rows: [{ rank: 1, name: 'Schweiz', points: 1 }] }] };
  const a = run('skialpin', 'skialpin', [], {}, s.rankings);
  assert.deepEqual(standingsOf('skialpin--clement-noel', [s]).map((x) => x.row.rank), [2]);
  assert.ok(weight('skialpin--clement-noel', a['skialpin--clement-noel'], [s]) < weight('skialpin--x-y', { results: [] }, [s]));
});

test('Sportler: Wintersport nennt nur Disziplinen, in denen jemand startet', () => {
  const next = ['Slalom Männer', 'Abfahrt Männer', 'Slalom Frauen'].map((what, i) => event(`n${i}`, 'Adelboden', '2027-01-10', { what, group: what.split(' ')[1] }));
  const a = run('skialpin', 'skialpin', [event('l', 'Levi', '2026-11-15', { what: 'Slalom Männer', group: 'Männer', top: ['Clément Noël'] })], {});
  assert.deepEqual(aheadOf('skialpin--clement-noel', a['skialpin--clement-noel'], [{ key: 'skialpin', events: next, rankings: [] }], Date.parse('2027-01-02')).events.map((x) => x.event.what), ['Slalom Männer']);
});

test('Sportler: Wikidata nur bei eindeutigem Treffer', async () => {
  const known = {};
  const row = (n, p, more = {}) => ({ n, p, sex: 'Q6581097', born: '1998-01-01T00:00:00Z', ...more });
  const want = ['Tom Kim', 'Kim Lee', 'Jan Hörl'].map((name) => [nameKey(name), { name }]);
  const n = await lookUp('golf', known, want, { now: Date.parse('2027-01-02'), ask: async () => [row('Tom Kim', 'Q1', { image: 'http://x/Tom%20Kim.jpg', from: 'KR' }), row('Kim Lee', 'Q2'), row('Kim Lee', 'Q3'), row('Jan Hörl', 'Q4', { born: '1823-01-01' })] });
  assert.equal(n, 3);
  assert.deepEqual([known['tom-kim'].item, known['tom-kim'].image, known['tom-kim'].flag], ['Q1', 'Tom Kim.jpg', 'kr']);
  assert.ok(!known['kim-lee'].item && !known['jan-horl'].item);
  assert.equal(await lookUp('golf', known, want, { now: Date.parse('2027-01-03'), ask: async () => assert.fail('nicht noch einmal fragen') }), 0);
});

test('Sportler: englische Schreibweise in der News-Suche', () => {
  const { queries, strong, weak } = athleteNews({ name: 'Daniil Medwedew', en: 'Daniil Medvedev', sport: 'Tennis' });
  assert.ok(queries.some((q) => q.lang === 'en' && q.q.includes('Medvedev')));
  assert.ok(strong.test('Daniil Medvedev wins') && weak.test('Medwedew siegt'));
});
