import test from 'node:test';
import assert from 'node:assert/strict';
import { findMates, shelf, SHELVES } from '../src/lib/mates.ts';
import { basketballRoster, date, hockeyTemplate, nameTemplate, lastSquad, squadTable } from '../scripts/lib/squads.mjs';
import { facts, honours, section, sections } from '../src/lib/article.ts';
import { readBio, readSeasons, years } from '../src/lib/bio.ts';
import { readProfiles } from '../src/lib/wikidata.ts';

const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('\n|-\n');

test('Kadertabelle mit PersonZelle, Links und Zwischenzeilen', () => {
  const wiki = `==== Kader 2026/27 ====
{| class="wikitable"
! data-sort-type="number"| Nr.
! Nat.
! Spieler
! Geburtstag
! im Verein seit
|- class="sortbottom"
! colspan="5"| Tor
|-
| '''{{0}}1'''|| {{DEU|#}} || {{PersonZelle|Paul|Bachmann|nl=1|style=text-align:left}} || {{DatumZelle|2005-07-19|style=text-align:right}} || 2024
|- class="sortbottom"
! colspan="5"| Abwehr
|-
| '''{{0}}4'''|| {{DEU|#}} || {{PersonZelle|Felix|Weber|k=Fußballspieler}} || 18. Januar 1995 || 2026<ref name="x" />
|-
${rows(14, (i) => `| ${i + 5} || {{AUT|#}} || style="text-align:left" |[[Max Muster (Fußballspieler, 200${i % 10})|Max Muster]] || {{DatumZelle|2000-01-02}} || 2020`)}
|}`;
  const s = squadTable(wiki);
  assert.equal(s.length, 16);
  assert.deepEqual(s[0], { name: 'Paul Bachmann', pos: 'G', no: '1', born: '2005-07-19', nation: 'DEU', since: '2024' });
  assert.equal(s[1].article, 'Felix Weber (Fußballspieler)');
  assert.equal(s[1].born, '1995-01-18');
  assert.equal(s[2].name, 'Max Muster');
  assert.equal(s[2].article, 'Max Muster (Fußballspieler, 2000)');
});

test('Kader der zweiten Mannschaft steht in Spalten', () => {
  const block = (names) => `|\n{|\n|-\n| '''Spieler''' || '''Nat.'''\n|-\n${names.map((n) => `| ${n} || {{DEU|#}}`).join('\n|-\n')}\n|}`;
  const wiki = `== Erste Mannschaft ==\n== Zweite Mannschaft ==\n{| class="wikitable"\n! Tor\n! Abwehr\n! Mittelfeld\n! Angriff\n|-\n${[['Anna A', 'Bea B'], ['Cem C', 'Dan D', 'Eva E', 'Fin F'], ['Gil G', 'Hal H', 'Ida I', 'Jan J'], ['Kai K', 'Leo L', 'Mia M', '[[Nils N]]']].map(block).join('\n')}\n|}`;
  const s = squadTable(wiki, { second: true });
  assert.equal(s.length, 14);
  assert.deepEqual(s[2], { name: 'Cem C', pos: 'D', nation: 'DEU' });
  assert.equal(s[13].article, 'Nils N');
});

test('Kader in Spalten mit Nummer, Nation und Geburtstag', () => {
  const block = (names) => `|\n{|\n|-\n| '''Nr.''' || '''Nat.''' || '''Spieler''' || '''Geburtstag'''\n|-\n${names.map((n, i) => `| ${i + 1} || {{DEU|#}} || style="text-align:left" | {{nowrap|${n}{{FN|1}}}} || 07.01.2000`).join('\n|-\n')}\n|}`;
  const s = squadTable(`=== Kader 2026/27 ===\n{| class="wikitable"\n! Tor !! Abwehr  !! Mittelfeld !! Angriff\n|-\n${[['Anna A', 'Bea B'], ['Cem C', 'Dan D', 'Eva E', 'Fin F'], ['Gil G', 'Hal H', 'Ida I', 'Jan J'], ['Kai K', 'Leo L', 'Mia M', 'Nils N']].map(block).join('\n')}\n|}`);
  assert.equal(s.length, 14);
  assert.deepEqual(s[0], { name: 'Anna A', pos: 'G', no: '1', born: '2000-01-07', nation: 'DEU' });
});

test('Eishockey-Vorlage und Navigationsleiste', () => {
  const [p] = hockeyTemplate(`{{Eishockeykader/Spieler|Format={{{Format}}}\n| Vorname      = Peyton\n| Nachname     = Jones\n| Link         = Peyton Jones (Eishockeyspieler)\n| Position     = G\n| Nummer       = 41\n| Ländercode   = USA\n| Seit         = 2025\n| Geburtsdatum = {{DatumZelle|1996-02-14|kurz=0}}\n| Geburtsort   = [[Langhorne (Pennsylvania)|Langhorne]], [[Pennsylvania]]\n}}`);
  assert.deepEqual(p, { name: 'Peyton Jones', article: 'Peyton Jones (Eishockeyspieler)', pos: 'G', no: '41', born: '1996-02-14', nation: 'USA', since: '2025', place: 'Langhorne, Pennsylvania' });
  const nav = nameTemplate("{{Navigationsleiste\n|INHALT=\n{{nowrap|[[Junior Adamu]] &#124;}}\n{{nowrap|[[Timo Becker (Fußballspieler, 1997)|Timo Becker]] &#124;}}\n{{nowrap|Johannes Siebeking &#124;}}\n{{nowrap|'''Cheftrainer:''' [[Miron Muslić]]}}\n}}");
  assert.deepEqual(nav.map((x) => x.name), ['Junior Adamu', 'Timo Becker', 'Johannes Siebeking']);
});

test('Daten in allen Schreibweisen', () => {
  assert.equal(date('13. März 2005'), '2005-03-13');
  assert.equal(date('4. Jänner 2001'), '2001-01-04');
  assert.equal(date('01.07.2023'), '2023-07-01');
  assert.equal(date('unbekannt'), undefined);
});

test('Steckbrief, Erfolge und Abschnitte aus einem Artikel', () => {
  const wiki = `{{Infobox Fußballunternehmen
| kurzname = TSV 1860 München
| sitz_verein = [[München]], [[Bayern]]
| gründung_verein = 17. Mai 1860
| mitglieder = 30.000 <small>(September 2026)</small>
| trainer = [[Alper Kayabunar]]
| stadion = [[Städtisches Stadion an der Grünwalder Straße|Städtisches Stadion<br />an der Grünwalder Straße]]
| plätze = 15.000
}}
Text
== Erfolge im Fußball ==
=== Meisterschaften ===
* [[Deutsche Fußballmeisterschaft|Deutscher Meister]]: 1966<ref>x</ref>
** Nebenpunkt
== Kader ==
* kein Erfolg`;
  assert.deepEqual(facts(wiki), [['Gegründet', '17. Mai 1860'], ['Ort', 'München, Bayern'], ['Stadion', 'Städtisches Stadion an der Grünwalder Straße'], ['Plätze', '15.000'], ['Trainer', 'Alper Kayabunar'], ['Mitglieder', '30.000']]);
  assert.deepEqual(honours(wiki), ['Deutscher Meister: 1966']);
  const parts = section(sections('Einleitung\n== Karriere ==\nA\n=== Jugend ===\nB\n== Titel ==\nC'), /^Karriere/);
  assert.deepEqual(parts.map((p) => p.text), ['A', 'B']);
});

test('Stationen ohne Doppelungen, neueste zuerst', () => {
  const career = [{ p: 'Q1', s: 'a', c: 'Q5', n: 'FC Alt', from: '2010-01-01T00:00:00Z', to: '2012-01-01T00:00:00Z', games: '30', goals: '4' }, { p: 'Q1', s: 'a', c: 'Q5', n: 'FC Alt', from: '2010-07-01T00:00:00Z' }, { p: 'Q1', s: 'b', c: 'Q6', n: 'FC Neu', from: '2012-01-01T00:00:00Z' }];
  const out = readProfiles([{ p: 'Q1', k: 'height', v: '1.86' }, { p: 'Q1', k: 'image', v: 'http://commons.wikimedia.org/wiki/Special:FilePath/A%20B.jpg' }], career).Q1;
  assert.deepEqual(out.career, [{ c: 'FC Neu', f: 2012 }, { c: 'FC Alt', f: 2010, t: 2012, g: 30, s: 4 }]);
  assert.equal(out.height, 186);
  assert.equal(out.image, 'A B.jpg');
});

test('Stationen aus der Infobox: Fußball mit Leihe, Eishockey mit Draft', () => {
  const foot = readBio(`{{Infobox Fußballspieler
| bildname = A B.jpg
| größe = 184 cm
| geburtsort = [[Emmerich am Rhein]]
| jugendvereine_tabelle = {{Team-Station|{{0|0000}}–2007|SV Weichs}}
| vereine_tabelle = {{Team-Station|2022–2024|[[Hansa Rostock]]|68 {{0}}(4)}}
{{Team-Station|2024–|[[AC Florenz]]|51 (7)}}
{{Team-Station|2026–|[[FC Schalke 04]]|8 (1) |leihe=1}}
}}`);
  assert.deepEqual(foot.career, [{ c: 'FC Schalke 04', a: 'FC Schalke 04', f: 2026, g: 8, s: 1, l: 1 }, { c: 'AC Florenz', a: 'AC Florenz', f: 2024, g: 51, s: 7 }, { c: 'Hansa Rostock', a: 'Hansa Rostock', f: 2022, t: 2024, g: 68, s: 4 }]);
  assert.deepEqual(foot.youth, [{ c: 'SV Weichs', t: 2007 }]);
  const ice = readBio(`{{Infobox Eishockeyspieler\n | Größe = 185 cm\n | Gewicht = 88 kg\n | Schusshand = Links\n | Draft1 = NHL Entry Draft\n | Draftjahr1 = 2009\n | Runde1 = 3\n | Stelle1 = 86\n | Draftverein1 = [[Boston Bruins]]\n | Jahre1 = 2013–2014\n | Verein1 = [[Texas Stars]]<br />[[Idaho Steelheads]]\n | Jahre2 = seit 2025\n | Verein2 = [[Augsburger Panther]]\n}}`);
  assert.deepEqual(ice.draft, ['NHL 2009, Runde 3, Platz 86, Boston Bruins']);
  assert.deepEqual(ice.career.map((c) => [c.c, c.f, c.t]), [['Augsburger Panther', 2025, undefined], ['Texas Stars', 2013, 2014], ['Idaho Steelheads', 2013, 2014]]);
  assert.deepEqual(years('bis 2018'), { t: 2018 });
});

test('Saisonstatistik mit Platzhalterspalten', () => {
  const wiki = `{| class="toccolours"
|-
! colspan="3" |
! rowspan="99" |
! colspan="3" | Reguläre Saison
! rowspan="99" |
! colspan="3" | Playoffs
|-
! Saison
! Team
! Liga
! Sp
! T
! V
! Sp
! T
! V
|-
| [[DEL 2023/24|2023/24]]
| rowspan="2" | [[Grizzlys Wolfsburg]]
| DEL
| 50
| 5
| 3
| –
| –
| –
|-
| 2024/25
| DEL
| 47
| 4
| 4
| 17
| 1
| 1
|-
! colspan="3" | Gesamt
! 97 !! 9 !! 7
! 17 !! 1 !! 1
|}`;
  const t = readSeasons(wiki);
  assert.deepEqual(t.labels, ['Sp', 'T', 'V']);
  assert.deepEqual(t.rows, [{ season: '2024/25', team: 'Grizzlys Wolfsburg', league: 'DEL', main: ['47', '4', '4'], playoffs: ['17', '1', '1'] }, { season: '2023/24', team: 'Grizzlys Wolfsburg', league: 'DEL', main: ['50', '5', '3'], playoffs: ['', '', ''] }]);
});

test('Kader ausländischer Vereine und der Frauen', () => {
  const fs = Array.from({ length: 15 }, (_, i) => `{{Fs player|no=${i + 1}|nat=ESP|pos=${i ? 'DF' : 'GK'}|name=[[Spieler ${'abcdefghijklmno'[i]} (Fußballspieler)|Spieler ${'abcdefghijklmno'[i]}]] {{Kapitän}}|other=Leihe}}`).join('\n');
  const a = squadTable(`== Kader ==\n{{Fs start}}\n${fs}\n{{Fs end}}`);
  assert.equal(a.length, 15);
  assert.deepEqual(a[0], { name: 'Spieler a', article: 'Spieler a (Fußballspieler)', pos: 'G', no: '1', nation: 'ESP' });
  const col = (n) => `|\n{| class="x"\n${Array.from({ length: 4 }, (_, i) => `| {{0}}${i + 1} || {{DEU|#}} || [[Frau ${n}${'abcd'[i]}]]`).join('\n|-\n')}\n|}`;
  const b = squadTable(`== Kader ==\n{| class="wikitable"\n! Tor\n! Abwehr\n! Mittelfeld\n! Angriff\n|-\n${['t', 'a', 'm', 's'].map(col).join('\n')}\n|}`);
  assert.equal(b.length, 16);
  assert.deepEqual(b[4], { name: 'Frau aa', article: 'Frau aa', pos: 'D', no: '1', nation: 'DEU' });
});

test('Frühere Mitspieler: gleicher Verein, mehr als ein gemeinsames Jahr, heute nicht zusammen', () => {
  const career = { a: [{ c: 'FC X', f: 2018, t: 2021 }], b: [{ c: 'fc x', f: 2019, t: 2023 }], c: [{ c: 'FC X', f: 2020, t: 2021 }], d: [{ c: 'FC X', f: 2018, t: 2021 }] };
  const players = [{ id: 'a', team: '1' }, { id: 'b', team: '2' }, { id: 'c', team: '3' }, { id: 'd', team: '1' }];
  const all = findMates(players, (id) => career[id]);
  assert.deepEqual(all.a.map(([id, , from, to]) => [id, from, to]), [['b', 2019, 2021], ['c', 2020, 2021]]);
  assert.ok(Array.from({ length: 50 }, (_, i) => shelf(`Q${i}`)).every((n) => n >= 0 && n < SHELVES));
});

test('Basketballkader nur aus der laufenden Saison, nicht von den Frauen', () => {
  const roster = (saison, liga, names) => `{{BB Roster/Titel\n|team = x\n|saison = ${saison}\n|liga = ${liga}\n}}\n{{BB Roster/Guards}}\n${names.map((n, i) => `{{BB Roster/Spieler\n|nr = ${i}\n|nat = GER\n|name = [[${n}]]\n|geburt = 24.03.2000\n}}`).join('\n')}\n{{BB Roster/Ende}}`;
  const names = (x) => Array.from({ length: 9 }, (_, i) => `${x} Nummer${i}`);
  const old = roster('2025/2026', 'BBL', names('Alt')), women = roster('2026/2027', '1. Damen-Basketball-Bundesliga', names('Anna')), now = roster('2026/2027', 'BBL', names('Neu'));
  assert.deepEqual(basketballRoster(old + women, 2026), []);
  const list = basketballRoster(`${old}\n${women}\n${now}`, 2026);
  assert.equal(list.length, 9);
  assert.deepEqual(list[1], { name: 'Neu Nummer1', article: 'Neu Nummer1', pos: 'Guard', no: '1', born: '2000-03-24', nation: 'DEU' });
  assert.equal(basketballRoster(`=== Mannschaft 2026/27 ===\n${old}`, 2026).length, 9);
});
test('Eishockeykader in einer Zeile', () => {
  const [p] = hockeyTemplate('{{Eishockeykader/Spieler|Nummer=32|Vorname=Sebastian|Nachname=Dahm|Position=G|Geburtsdatum={{DatumZelle|kurz=0|1987-02-28}}|Seit=2020|Geburtsort=[[Kopenhagen]], [[Dänemark]]}}');
  assert.deepEqual([p.name, p.born, p.since, p.place], ['Sebastian Dahm', '1987-02-28', '2020', 'Kopenhagen, Dänemark']);
});

test('Letzter Kader bleibt, aber nie der der ersten Mannschaft', () => {
  const old = ['A', 'B', 'C', 'D'].map((name) => ({ name, team: 'bremen-ii' }));
  assert.deepEqual(lastSquad(old, 'bremen-ii', [{ name: 'A', team: 'bremen' }]).map((p) => p.name), ['B', 'C', 'D']);
  assert.deepEqual(lastSquad(old, 'bremen-ii', ['A', 'B', 'C'].map((name) => ({ name, team: 'bremen' }))), []);
  assert.deepEqual(lastSquad(undefined, 'bremen-ii', []), []);
});
