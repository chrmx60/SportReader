import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cupCalendar } from '../scripts/lib/calendar.mjs';
import { countryOf } from '../scripts/lib/country.mjs';
import { templates } from '../scripts/lib/wikitable.mjs';
import { teamFrom } from '../scripts/providers/cup-openliga.mjs';
import { score, stale, teamIn, toCup, when } from '../scripts/providers/cup-wiki.mjs';
import { currentStage, groupsOf, groupTable, knockout, ownTeam, stagesOf } from '../src/lib/cup.ts';
import { fromOpenLiga } from '../src/lib/openliga.ts';
import { iso } from '../src/lib/nation.ts';

let n = 0;
const match = (roundName, home, away, hs = null, as = null, more = {}) => ({ id: `o${++n}`, round: null, roundName, utc: `2027-01-${String(10 + n % 18).padStart(2, '0')}T18:00:00Z`, home, away, status: hs == null ? 'scheduled' : 'final', hs, as, decided: null, goals: [], venue: null, ...more });
const play = (matches, more = {}) => ({ sport: 'football', teams: [...new Set(matches.flatMap((m) => [m.home, m.away]))].map((slug) => ({ slug, name: slug, short: slug, colors: [], open: slug.startsWith('offen') || undefined })), matches, ...more });
const pairs = (r) => r.ties.map((t) => `${t.a}-${t.b}${t.winner ? `=${t.winner}` : ''}`);

test('Gruppe: bei gleichen Punkten zählt der direkte Vergleich vor der Tordifferenz', () => {
  const g = 'Gruppe A';
  const list = [match(g, 'a', 'b', 1, 0), match(g, 'b', 'c', 9, 0), match(g, 'c', 'a', 2, 1), match(g, 'a', 'd', 1, 0), match(g, 'b', 'd', 1, 0), match(g, 'c', 'd', 0, 3)];
  // a und b haben je 6 Punkte. b hat die bessere Tordifferenz, a hat das direkte Duell gewonnen.
  assert.deepEqual(groupTable(['d', 'c', 'b', 'a'], list, play(list)).map((r) => [r.slug, r.points]), [['a', 6], ['b', 6], ['d', 3], ['c', 3]]);
  assert.deepEqual(groupTable(['d', 'c'], [], play(list)).map((r) => r.slug), ['d', 'c']);
});

test('Hauptrunde übernimmt nur Spiele gegen Mitgereiste', () => {
  const list = [match('Gruppe A', 'a', 'b', 30, 20), match('Gruppe A', 'a', 'x', 40, 10), match('Gruppe I', 'a', 'c', 25, 25)];
  const p = play(list, { sport: 'handball' });
  const [g] = groupsOf(p, { name: 'Hauptrunde', carry: true, advance: 2, groups: [{ name: 'Gruppe I', teams: ['a', 'b', 'c'] }] });
  assert.deepEqual(g.rows.map((r) => [r.slug, r.played, r.points, r.diff]), [['a', 2, 3, 10], ['c', 1, 1, 0], ['b', 1, 0, -10]]);
});

test('Hin- und Rückspiel sind ein Duell, das nächste Duell bestimmt die Reihenfolge', () => {
  const at = (d) => ({ utc: `2027-03-${d}T20:00:00Z` });
  const p = play([
    match('Viertelfinale Hinspiele', 'a', 'b', 2, 1, at('01')), match('Viertelfinale Hinspiele', 'c', 'd', 0, 0, at('01')), match('Viertelfinale Hinspiele', 'e', 'f', 1, 0, at('02')), match('Viertelfinale Hinspiele', 'g', 'h', 1, 0, at('02')),
    match('Viertelfinale Rückspiele', 'b', 'a', 3, 1, at('08')), match('Viertelfinale Rückspiele', 'd', 'c', 1, 0, at('08')), match('Viertelfinale Rückspiele', 'f', 'e', 0, 0, at('09')),
    match('Halbfinale Hinspiele', 'e', 'b', null, null, at('20')),
  ]);
  const { rounds } = knockout(p);
  assert.deepEqual(rounds.map((r) => r.name), ['Viertelfinale', 'Halbfinale']);
  assert.deepEqual(pairs(rounds[0]).slice(0, 2), ['e-f=e', 'a-b=b']);
  assert.deepEqual(pairs(rounds[0]).sort(), ['a-b=b', 'c-d=d', 'e-f=e', 'g-h']); // g-h: Rückspiel fehlt
  assert.deepEqual(rounds[0].ties.map((t) => t.next), [0, 0, -1, -1]);
  assert.deepEqual(rounds[0].ties[1].score, [3, 4]);
});

test('Spiel um Platz 3 steht nicht im Baum, fehlende Sieger verrät die nächste Runde', () => {
  const at = (d) => ({ utc: `2027-06-${d}T20:00:00Z` });
  const semi = (hs) => [match('Halbfinale', 'a', 'b', hs, 1, at('01')), match('Halbfinale', 'c', 'd', 2, 0, at('02')), match('Finale', 'b', 'c', null, null, at('05'))];
  const { rounds, extra } = knockout(play([...semi(0), match('Finale', 'a', 'd', null, null, at('04'))]));
  assert.deepEqual(rounds.map(pairs), [['a-b=b', 'c-d=c'], ['b-c']]);
  assert.equal(extra.length, 1);
  assert.deepEqual(knockout(play(semi(1))).rounds.map(pairs), [['a-b=b', 'c-d=c'], ['b-c']]);
});

test('Eigenes Team nur, solange es noch spielt; verfolgte Vereine gehen vor', () => {
  const now = Date.parse('2027-01-01T00:00:00Z');
  const cup = { ...play([match('1. Runde', '1860', 'kiel', 0, 2), match('Viertelfinale', 'bayern', 'augsburg')]), season: 2026, own: 'bayern' };
  assert.equal(ownTeam(cup, ['1860', 'augsburg'], now), 'augsburg');
  assert.equal(ownTeam(cup, ['1860'], now), 'bayern');
  assert.equal(ownTeam({ ...cup, own: undefined }, ['1860'], now), undefined);
});

test('Wikipedia: Zeiten, Ergebnisse und Teams', () => {
  assert.deepEqual(when('13. Januar 2027', '20:30'), { utc: '2027-01-13T19:30:00Z', tentative: undefined });
  assert.equal(when('15. Mai 2026', '16:20 Uhr<br />(Ortszeit)').utc, '2026-05-15T14:20:00Z');
  assert.equal(when('29. Januar 2027', '17:30/18:00').tentative, true);
  assert.equal(when('offen', ''), null);
  assert.deepEqual(score({ ergebnis: '28:28', nach7m: '33:31' }), { value: [33, 31], decided: 'SO' });
  assert.deepEqual(score({ ergebnis: '26:26', 'verlängerung1': '31:30' }), { value: [31, 30], decided: 'OT' });
  assert.deepEqual(score({ ergebnis: '4:3 n.&thinsp;P.' }), { value: [4, 3], decided: 'SO' });
  assert.equal(score({ ergebnis: '' }), null);
  assert.equal(teamIn("{{FIN|#}} '''Finnland'''").slug, 'fin');
  assert.equal(teamIn('{{DEU|Deutsche Männer-Handballnationalmannschaft}}').name, 'Deutschland');
  assert.deepEqual([teamIn('1. Gruppe A').open, teamIn('III 2').name, teamIn('').name], [true, '2. Gruppe III', 'Offen']);
});

const box = (date, a, b, result = '') => `{{Handballbox\n|datum = ${date}\n|zeit = 18:00\n|team1 = ${a}\n|team2 = ${b}\n|ergebnis = ${result}\n|stadion = [[Lanxess Arena]], [[Köln]]\n}}`;
const article = `== Turnierverlauf ==
=== Vorrunde ===
==== Gruppe A ====
Text<ref name="a/b" /> und mehr<ref>Beleg</ref>
{{Handballtabelle/Zeile-International|Rang=1|Verein={{DEU|Deutsche}}|S=0}}
{{Handballtabelle/Zeile-International|Rang=2|Verein={{TUN|Tunesische}}|S=0}}
${box('13. Januar 2027', 'Deutschland {{DEU|#}}', '{{TUN|#}} Tunesien', '30:20')}
=== Finalrunde ===
{{Turnierplan8-Bem-Platz3
| RD1 = Viertelfinale
| RD1-seed1 = I 1
| RD1-team1 = {{DEU|#}} Deutschland
| RD1-seed2 = III 2
| RD1-team2 =
}}
==== Viertelfinale ====
${box('26. Januar 2027', 'Deutschland {{DEU|#}}', '')}
${box('26. Januar 2027', '', '')}
<!-- ==== Halbfinale ====
${box('29. Januar 2027', '', '')} -->`;
test('Wikipedia: Artikel wird zu Gruppen, Spielen und Turnierbaum', () => {
  const cfg = { key: 'wm', kind: 'handball', season: 2027, own: 'ger', stages: [{ name: 'Vorrunde', advance: 1 }, { name: 'Hauptrunde', carry: true }] };
  const cup = toCup(article, cfg);
  assert.deepEqual(cup.matches.map((m) => m.id), ['wm-gruppe-a-1', 'wm-viertelfinale-1', 'wm-viertelfinale-2']);
  assert.equal(cup.matches[0].venue, 'Lanxess Arena, Köln');
  assert.deepEqual(cup.stages.map((s) => s.name), ['Vorrunde', 'K.-o.']);
  assert.equal(currentStage(cup), 1);
  const { rounds } = knockout(cup, stagesOf(cup)[1]);
  assert.deepEqual(rounds.map((r) => r.ties.length), [4, 2, 1]);
  assert.equal(rounds[0].ties[0].matches[0].id, 'wm-viertelfinale-1');
  assert.deepEqual(rounds[0].ties.map((t) => t.next), [0, 0, 1, 1]);
  assert.ok(stale(cup, 1, Date.parse('2027-01-26T18:30:00Z')) && !stale(cup, Date.parse('2027-01-20T10:00:00Z'), Date.parse('2027-01-20T12:00:00Z')));
  const ics = cupCalendar({ key: 'wm', name: 'Handball-WM', short: 'Handball-WM' }, cup);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3);
  assert.match(ics, /SUMMARY:Deutschland – Tunesien \(Handball-WM\\, Gruppe A\)/);
  assert.equal(templates(article, /^Handballbox$/)[0].path.at(-1), 'Gruppe A');
});

test('OpenLigaDB: Verlängerung im Pokal und Flaggen der Spieler', () => {
  const r = (resultName, a, b, t) => ({ resultName, pointsTeam1: a, pointsTeam2: b, resultTypeID: t });
  const m = fromOpenLiga({ matchID: 1, matchDateTimeUTC: '2026-04-23T18:45:00Z', matchIsFinished: true, matchResults: [r('Endergebnis', 1, 1, 2), r('Nachspielzeit', 2, 1, 4)], team1: {}, team2: {} });
  assert.deepEqual([m.hs, m.as, m.decided], [2, 1, 'OT']);
  const p = teamFrom({ teamName: 'Gary Mawson', teamIconUrl: 'https://x/Flag_of_the_United_States_%28DDD%29.svg?utm=1' }, 'player');
  assert.deepEqual([p.flag, p.code], ['us', 'Mawson']);
});

test('Jede Flagge liegt bei', () => {
  for (const c of iso.keys()) assert.ok(existsSync(`public/flags/${countryOf(c).flag}.svg`), c);
  for (const c of ['England', 'Schottland', 'Wales', 'Northern Ireland', 'Färöer']) assert.ok(existsSync(`public/flags/${countryOf(c).flag}.svg`), c);
  for (const s of JSON.parse(readFileSync('config/series.json', 'utf8')).filter((x) => x.cup)) assert.ok(s.kind && s.provider.startsWith('cup-'), s.key);
});
