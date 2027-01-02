import test from 'node:test';
import assert from 'node:assert/strict';
import { portraits, seasonPage } from '../scripts/lib/clubseason.mjs';

const head = ['No.', 'Name', 'Nationality', 'Position', 'Date of birth (age)', 'Signed from', 'Signed in', 'Contract ends', 'Apps.', 'Goals'].map((x) => `! style="color:white;"| ${x}`).join('\n');
const page = `==Squad==
{| class="wikitable"
|-
${head}
|-
! colspan="11" | Defenders
|-
| 6
| Benedict Hoppe
| {{flagicon|GER}}
| DF
| {{birth date and age|df=yes|2001|2|16}}
| [[Türkgücü München]]
| 2025
|
| 11
| 0
|-
| 24
| [[Mark Gevorgyan]]
| {{birth date and age2|df=yes|2025|5|17|2005|6|1}}
| Academy
| 2026
| 2028<ref name="x">{{cite web |title=2030}}</ref>
| 8
| 1
|}
===Appearances and goals===
{{Efs start|Regionalliga Bayern|DFB-Pokal|Bavarian Cup}}
{{Efs player|no=6 |name=Benedict Hoppe|pos=DF|nat=GER   |3+4|0|1|0|3|0}}
{{Efs player|no=24|name=[[Mark Gevorgyan (footballer)|Mark Gevorgyan]]|pos=DF|nat=ARM |7+1|1|0|0|0+2|0}}
|}`;

test('Saisonartikel: Vorverein, Vertrag und Einsätze je Wettbewerb', () => {
  const [hoppe, mark] = seasonPage(page);
  assert.deepEqual(hoppe, { name: 'Benedict Hoppe', born: '2001-02-16', no: '6', from: { name: 'Türkgücü München', title: 'Türkgücü München' }, until: undefined, cups: [['Regionalliga Bayern', 7, 0], ['DFB-Pokal', 1, 0], ['Toto-Pokal', 3, 0]] });
  // Nation und Position fehlen in dieser Zeile, die Jahreszahl der Quelle ist kein Vertragsende.
  assert.deepEqual([mark.born, mark.from, mark.until], ['2005-06-01', undefined, 2028]);
  assert.deepEqual(mark.cups, [['Regionalliga Bayern', 8, 1], ['Toto-Pokal', 2, 0]]);
});

test('Fotos nur bei genau diesem Namen', () => {
  const files = ['File:TSV 1860 Munich Training 17 (Lasse Faßmann).jpg', 'File:TSV 1860 Munich Training 10 (cropped).jpg', 'File:TSV 1860 Munich Training 21 (Emre Erdoğan).jpg'];
  const found = portraits(files, [{ name: 'Lasse Faßmann' }, { name: 'Emre Erdoğan' }, { name: 'Lance Fiedler' }]);
  assert.deepEqual([...found], [['Lasse Faßmann', 'TSV 1860 Munich Training 17 (Lasse Faßmann).jpg'], ['Emre Erdoğan', 'TSV 1860 Munich Training 21 (Emre Erdoğan).jpg']]);
});
