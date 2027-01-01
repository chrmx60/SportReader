import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seriesCalendar } from '../scripts/lib/calendar.mjs';
import { landOf } from '../scripts/lib/country.mjs';
import { draw, person, player } from '../scripts/lib/draw.mjs';
import { boards, calendar as golf, ranking, rankings as golfRankings } from '../scripts/providers/golf.mjs';
import { calendar as tennis, lastDay, rankings, wanted } from '../scripts/providers/tennis.mjs';
import { tables } from '../scripts/lib/wikitable.mjs';
import { isDone, isRunning, yearBefore } from '../src/lib/series.ts';

test('Tennis: Namen aus Flaggenvorlagen', () => {
  assert.equal(person('Daniil Sergejewitsch Medwedew'), 'Daniil Medwedew');
  assert.equal(person('Tommy Paul (Tennisspieler)'), 'Tommy Paul');
  assert.deepEqual(player("'''{{ESP|Carlos Alcaraz|C. Alcaraz}}'''"), { name: 'Carlos Alcaraz', flag: 'es', short: 'Alcaraz' });
  assert.deepEqual(player('{{NIX2|Karen Abgarowitsch Chatschanow|K. Chatschanow}}'), { name: 'Karen Chatschanow', flag: undefined, short: 'Chatschanow' });
  assert.equal(player('{{DEU|Jan-Lennard Struff|J.-L. Struff}}').short, 'Struff');
  assert.equal(player('Freilos'), null);
  assert.equal(player(''), null);
});

const cell = (r, i, name, sets) => `| RD${r}-team${i}=${name}\n${sets.map((s, k) => `| RD${r}-score${i}-${k + 1}=${s}`).join('\n')}`;
const plan = (size, body) => `{{Turnierplan${size}-3\n${body.join('\n')}\n}}`;
const P = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map((x) => `{{DEU|Ziel=Spieler ${x}}}`);
const b = (s) => `'''${s}'''`;
test('Tennis: Turnierbaum aus Teilen und Schlussrunden, Tiebreak, Aufgabe, kampflos', () => {
  const half = (x) => plan(4, [cell(1, 1, b(P[x]), ['7', '6']), cell(1, 2, P[x + 1], ['6<sup>5</sup>', '3']), cell(1, 3, b(P[x + 2]), ['6', '2']), cell(1, 4, P[x + 3], ['4', 'r']), cell(2, 1, b(P[x]), ['w.', 'o.']), cell(2, 2, P[x + 2], ['', ''])]);
  const text = `== Einzel ==\n=== Finale ===\n${plan(2, [cell(1, 1, P[0], ['']), cell(1, 2, P[4], [''])])}\n=== Obere Hälfte ===\n${half(0)}\n=== Untere Hälfte ===\n${half(4)}\n== Doppel ==\n${plan(8, [cell(1, 1, P[0], ['6'])])}`;
  const d = draw(text);
  assert.deepEqual(d.rounds.map((r) => [r.name, r.matches.length]), [['Viertelfinale', 4], ['Halbfinale', 2], ['Finale', 1]]);
  const [first, second] = d.rounds[0].matches;
  assert.deepEqual([first.sets, first.win], [[[7, 6, 5], [6, 3]], 0]);
  assert.deepEqual([second.sets, second.win, second.note], [[[6, 4]], 0, 'Aufgabe']);
  assert.deepEqual([d.rounds[1].matches[0].note, d.rounds[1].matches[0].win], ['kampflos', 0]);
  assert.deepEqual([d.rounds[2].matches[0].win, d.rounds[2].matches[0].p.map((i) => d.players[i].name)], [null, ['Spieler A', 'Spieler E']]);
  assert.equal(draw('== Einzel ==\nNoch nichts'), null);
  // Ein Doppel unter falscher Überschrift ist kein Einzel.
  assert.equal(draw(plan(2, [cell(1, 1, `${P[0]}<br />${P[1]}`, ['6']), cell(1, 2, `${P[2]}<br />${P[3]}`, ['4'])])), null);
});

const SIDE = { tour: 'ATP', sub: 'Herren', slam: 'Herreneinzel' };
const head = '{| class="wikitable"\n! Datum\n! Turnier\n! Sieger\n! Finalgegner\n! Ergebnis\n';
const row = (day, title, rest = '|\n|\n|') => `|-\n| ${day}\n| ${title}\n${rest}\n`;
const year = (body) => `== Turnierplan ==\n=== Januar ===\n${head}${body}|}`;
test('Tennis: Kalender mit Siegern, Kategorien, Enddatum und Artikelnamen', () => {
  const list = tennis(year(
    row('11.01.', '[[ATP Adelaide|Adelaide International]]<br />{{AUS|Adelaide|Adelaide}}, [[Australien]]<br />[[ATP Tour 250]] – Hartplatz<br />28E / 24D', "| {{CZE|Ziel=Tomáš Macháč}}\n| {{NIX2|Daniil Sergejewitsch Medwedew|Daniil Medwedew}}\n| [[Adelaide International 2026/Herren|6:4, 6:7<sup>2</sup>, 6:2]]")
    + row('17.01.', '[[Australian Open]]<br />{{AUS|Melbourne|Melbourne}}, [[Australien]]<br />[[Grand Slam (Tennis)|Grand Slam]] – Hartplatz<br />128E')
    + row('20.01.', '[[Laver Cup]]<br /><br />Hartplatz (Halle)', '| [[Datei:Europe.svg]]\n| [[Datei:Globe.svg]]\n| 13:5')
    + row('25.01.', '[[ATP Tour 250]] – Hartplatz<br />28E'),
  ), 2026, SIDE);
  assert.deepEqual(list.map((x) => x.event.id), ['2026-adelaide', '2026-australian-open', '2026-laver-cup']);
  const [a, o, l] = list;
  assert.deepEqual([a.event.top, a.event.level, a.event.place, a.event.big, a.finals[0].score], [['Tomáš Macháč', 'Daniil Medwedew'], 'ATP 250', 'Adelaide', undefined, '6:4, 6:7, 6:2']);
  assert.deepEqual(a.articles, ['Adelaide International 2026/Herren']);
  assert.deepEqual([o.articles, o.event.big, l.event.top, l.articles], [['Australian Open 2026/Herreneinzel'], true, undefined, []]);
  const ends = (day, name, level) => tennis(year(row(day, `[[X|${name}]]<br />{{CAN|Ort|Ort}}, Land<br />${level} – Hartplatz`)), 2027, SIDE)[0].event.end.slice(0, 10);
  assert.equal(ends('17.01.', 'Australian Open', 'Grand Slam'), '2027-01-31');
  assert.equal(ends('11.01.', 'A', 'ATP Tour 250'), '2027-01-17');
  assert.equal(ends('03.03.', 'Indian Wells', 'ATP Tour Masters 1000'), '2027-03-14');
  assert.equal(ends('01.08.', 'National Bank Open', 'ATP Tour Masters 1000'), '2027-08-12');
  assert.equal(ends('29.09.', 'China Open', 'ATP Tour 500'), '2027-10-05');
});

test('Tennis: Enddatum aus dem Artikel, Abruf nur solange nötig', () => {
  const day = (s, y = 2027) => new Date(lastDay(`| Datum = ${s}\n`, y)).toISOString().slice(0, 10);
  assert.deepEqual([day('4.3.2026 – 15.3.2026'), day('13. – 19. April 2026'), day('17. bis 31. Januar')], ['2026-03-15', '2026-04-19', '2027-01-31']);
  assert.equal(lastDay('kein Datum', 2027), null);
  const e = { start: '2027-01-17T12:00:00Z', end: '2027-01-31T12:00:00Z' }, at = (s) => Date.parse(s);
  assert.equal(wanted(e, undefined, at('2027-01-10T00:00:00Z')), false);
  assert.equal(wanted(e, 'offen', at('2027-01-14T00:00:00Z')), true);
  assert.equal(wanted(e, 'fertig', at('2027-02-05T00:00:00Z')), false);
  assert.equal(wanted(e, 'offen', at('2027-04-01T00:00:00Z')), false);
});

test('Tennis: Rangliste mit geteilten Plätzen und Spielern ohne Flagge', () => {
  const r = (n, who, p) => `|-\n|${n}\n|${who}|| ${p} || x\n`;
  const text = `== ATP doubles ==\n{| class="wikitable"\n! colspan="4" |[[ATP rankings]] (doubles) {{As of|2026|12|07|df=UK}}\n|-\n! No.\n! Player\n! Points\n! Move\n${r('[[L#x|1]]', '{{flagathlete|[[Harri Heliövaara]]|FIN}}', '8,530')}${r('=', '{{flagathlete|[[Henry Patten]]|GBR}}', '8,530')}${r(3, '{{noflag}} [[Daniil Medvedev]]', '4,220')}${r(4, '{{flagathlete|[[A B]]|GER}}', '4,000')}${r(5, '{{flagathlete|[[C D]]|USA}}', '3,000')}|}`;
  const [l] = rankings(text, 'ATP');
  assert.deepEqual([l.name, l.date, l.rows.map((x) => [x.rank, x.name, x.sub, x.points]).slice(0, 3)], ['Doppel', '2026-12-07', [[1, 'Harri Heliövaara', 'Finnland', 8530], [1, 'Henry Patten', 'Großbritannien', 8530], [3, 'Daniil Medvedev', undefined, 4220]]]);
});

const tour = (rows, when = 'Date') => `==Schedule==\n{| class="wikitable"\n!${when}\n!Tournament\n!Location\n!Purse<br>($)\n!Winner(s)\n!Notes\n${rows.map((r) => `|-\n${r.map((c) => `|${c}`).join('\n')}`).join('\n')}\n|}`;
test('Golf: Kalender, Absagen, Teams, Saisonbeginn im Vorjahr', () => {
  const pga = golf(tour([
    ['<s>Jan 11</s>', '[[The Sentry]]', 'Hawaii', '–', "''Canceled''", 'Signature event'],
    ['Apr 12', "'''[[2026 Masters Tournament|Masters Tournament]]'''", 'Georgia', '22,500,000', "{{flagicon|NIR}} '''[[Rory McIlroy]]''' (30)", "[[Men's major golf championships|Major championship]]"],
    ['Apr 26', '[[Zurich Classic]]', 'Louisiana', '9,500,000', '{{flagicon|ENG}} [[Alex Fitzpatrick]] (1) and<br>{{flagicon|ENG}} [[Matt Fitzpatrick]] (5)', 'Team event'],
    ['May 3', "'''[[<!--2027 PGA|-->PGA Championship]]'''", 'Texas', '', '{{flagicon|}}', 'Major championship'],
  ]), 2026);
  assert.deepEqual(pga.map((x) => [x.event.id, x.event.start.slice(5, 10), x.event.end.slice(5, 10), x.event.top?.[0], x.event.level]), [
    ['2026-sentry', '01-08', '01-11', undefined, 'Signature Event'], ['2026-masters-tournament', '04-09', '04-12', 'Rory McIlroy', 'Major'],
    ['2026-zurich-classic', '04-23', '04-26', 'Alex Fitzpatrick und Matt Fitzpatrick', undefined], ['2026-pga-championship', '04-30', '05-03', undefined, 'Major']]);
  assert.equal(pga[0].event.cancelled, true);
  assert.deepEqual(pga[3].articles, ['2026 PGA Championship']);
  assert.equal(pga[1].event.note, 'Major, 22,5 Mio. $ Preisgeld');
  const euro = golf(tour([['29 Nov', '[[A]]', 'Australia', '', '{{flagicon|DEU}} [[X Y]] (2)', ''], ['24 Jan', '[[B]]', 'UAE', '', '{{flagicon|}}', '']]), 2027);
  assert.deepEqual(euro.map((x) => [x.event.end.slice(0, 10), x.event.place]), [['2026-11-29', 'Australien'], ['2027-01-24', 'VAE']]);
});

test('Golf: Leaderboard mit geteilten Plätzen, Cut und Rückzug', () => {
  const board = (rows) => `{| class="wikitable"\n!Place!!Player!!Score!!To par\n${rows.map((r) => `|-\n|${r.join(' || ')}`).join('\n')}\n|}`;
  const text = `==Round summaries==\n===First round===\n${board([['1', '{{flagicon|USA}} [[A B]]', '64', '−6'], ['T2', '{{flagicon|NIR}} [[C D]] (c)', '66', '−4'], ['T2', '{{flagicon|ENG}} [[E F]]', '66', '−4']])}\n===Final round===\n${board([['1', '{{flagicon|USA}} [[A B]] (a)', '64-69-70-73=276', '−4'], ['T2', '{{flagicon|NIR}} [[C D]]', '66-70-70-70=276', 'E'], ['CUT', '{{flagicon|ENG}} [[E F]]', '66-80=146', '+6'], ['WD', '[[G H]]', '75', '+5']])}`;
  const [end, first] = boards(text);
  assert.deepEqual([end.name, first.name, first.rows.length], ['Endstand', 'Nach Runde 1', 3]);
  assert.deepEqual(end.rows, [{ pos: 1, name: 'A B', sub: 'USA, 64, 69, 70, 73', value: '−4' }, { pos: 2, name: 'C D', sub: 'Nordirland, 66, 70, 70, 70', value: 'Par' }, { pos: null, name: 'E F', sub: 'England, 66, 80', value: 'Cut' }, { pos: null, name: 'G H', sub: '75', value: 'Zurückgezogen' }]);
  assert.deepEqual(boards('===First round===\nText'), []);
});

test('Golf: Weltrangliste und Race to Dubai', () => {
  const world = `==Current top 10==\nThe points as of 27 December 2026, which\n{| class="wikitable"\n!Rank!!Change!!Player!!Points\n${[1, 2, 3, 4, 5].map((n) => `|-\n| ${n} || {{steady}} || {{flagicon|USA}} {{sortname|Max|Nr${n}}} || ${15 - n}.63`).join('\n')}\n|}`;
  const [l] = golfRankings(world, 'men', []);
  assert.deepEqual([l.date, l.digits, l.rows[0]], ['2026-12-27', 2, { rank: 1, name: 'Max Nr1', sub: 'USA', points: 14.63 }]);
  const [t] = tables('===Final standings===\n{|\n!Pos\n!Player\n!{{abbr|Total<br>pts|Total points}}\n|-\n|1\n|{{flagicon|NIR}} [[Rory McIlroy|McIlroy]]\n|5,045\n|}');
  assert.deepEqual(ranking(t, /^Total/), [{ rank: 1, name: 'Rory McIlroy', sub: 'Nordirland', points: 5045 }]);
  assert.equal(landOf('SCO'), 'Schottland');
});

test('Tour: laufende Turniere, Vorjahr, nur Großes im Kalender-Abo', () => {
  const e = (id, start, end, more = {}) => ({ id, season: +id.slice(0, 4), name: id, start: `${start}T12:00:00Z`, end: `${end}T12:00:00Z`, ...more });
  const open = e('2027-ao', '2027-01-17', '2027-01-31', { big: true }), at = (s) => Date.parse(s);
  assert.deepEqual([isRunning(open, at('2027-01-17T02:00:00Z')), isDone(open, at('2027-01-31T20:00:00Z')), isDone(open, at('2027-02-01T02:00:00Z'))], [true, false, true]);
  const past = e('2026-ao', '2026-01-18', '2026-02-01', { top: ['X'] });
  assert.equal(yearBefore({ events: [past, open] }, open), past);
  const ics = seriesCalendar({ key: 'atp', name: 'Tennis' }, [open, e('2027-x', '2027-01-04', '2027-01-10')]);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 1);
});
