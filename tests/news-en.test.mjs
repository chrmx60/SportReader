import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { newsConfig, resolve } from '../config/teams.mjs';
import { athleteNews } from '../scripts/lib/athlete-news.mjs';
import { merge, relevant } from '../scripts/lib/news.mjs';
import { choose, pick, sourceList } from '../scripts/lib/sources.mjs';

const item = (title, source = 'X', text = '') => ({ title, source, text, url: 'https://example.com/a' });
const cfg = (name, sport) => newsConfig(resolve(name, name), sport);

test('Jeder Verein wird auch unter seinem englischen Namen gesucht', () => {
  const milan = cfg('AC Mailand');
  assert.deepEqual(milan.queries.filter((q) => q.lang === 'en').map((q) => q.q), ['"AC Milan"']);
  assert.ok(relevant(item('AC Milan approach Amad Diallo'), milan));
  assert.ok(!relevant(item('AC Milan Women win the derby'), milan));
  const chelsea = cfg('FC Chelsea');
  assert.ok(relevant(item('Chelsea sign a new striker'), chelsea));
  assert.ok(!relevant(item('Chelsea flower show opens'), chelsea));
});

test('Jede Runde fragt den Hauptbegriff und einen englischen ab', () => {
  const q = [{ q: 'a' }, { q: 'b' }, { q: 'c' }, { q: 'd', lang: 'en' }, { q: 'e', lang: 'en' }];
  assert.deepEqual(choose(q, 0).map((x) => x.q), ['a', 'd', 'b']);
  assert.deepEqual(choose(q, 1).map((x) => x.q), ['a', 'e', 'c']);
  assert.deepEqual(choose([{ q: 'a' }], 3).map((x) => x.q), ['a']);
  const { sources } = sourceList({ queries: q, strong: /a/, feeds: [{ url: 'https://example.com/feed', source: 'F' }] });
  assert.deepEqual(pick(sources, 1), [0, 4, 2, 5]);
});

test('Basketball aus Nördlingen gehört nicht zum AEV', () => {
  const aev = cfg('Augsburger Panther', 'hockey');
  assert.ok(!relevant(item('Eigner Angels Nördlingen setzen auf Wiedergutmachung', 'Presse Augsburg', 'Gegen die GiroLive-Panthers'), aev));
  assert.ok(!relevant(item('Neuer Trainer für die Panther', 'Presse Augsburg'), { ...aev, strong: /$^/ }));
  assert.ok(relevant(item('Panther gewinnen in Augsburg', 'Presse Augsburg'), aev));
});

test('Die österreichische Bundesliga gehört nicht zur deutschen', async () => {
  const never = new RegExp(JSON.parse(await readFile('config/news-en.json', 'utf8')).bl1.never, 'iu');
  const rule = { strong: /Bundesliga/, never };
  assert.ok(!relevant(item('Bundesliga: Rapid Wien holt Stürmer'), rule));
  assert.ok(relevant(item('Dortmund prepare for Bundesliga restart'), rule));
});

test('Sportler werden auf Deutsch und Englisch gesucht', () => {
  const n = athleteNews({ name: 'Nico Hülkenberg', sport: 'Motorsport' });
  assert.deepEqual(n.queries.slice(0, 2), [{ q: '"Nico Hülkenberg" Rennen' }, { q: '"Nico Hulkenberg" racing', lang: 'en' }]);
  assert.ok(relevant(item('Nico Hulkenberg signs'), n));
  assert.ok(relevant(item("Hulkenberg's F1 future"), n));
  assert.ok(!relevant(item('Hülkenberg eröffnet Bäckerei'), n));
});

test('Wetttipps und automatische Vorhersagen verschwinden, auch gespeicherte', () => {
  const date = new Date().toISOString();
  const make = (title, n) => ({ ...item(title), url: `https://example.com/${n}`, kind: 'article', date });
  const list = merge([make('Monza vs AC Milan prediction: 5 of 5 AI models back AC Milan', 1)], [make('Brest v Marseille: preview, betting tips and best odds', 2), make('AC Milan approach Amad Diallo', 3)]);
  assert.deepEqual(list.map((i) => i.title), ['AC Milan approach Amad Diallo']);
});

test('Andere Sprachen als Deutsch und Englisch fallen heraus', () => {
  const n = athleteNews({ name: 'Jannik Sinner', sport: 'Tennis' });
  for (const t of ['OPINION : Alors que la saison 2027 débute sans Sinner, le tennis est-il en train de se cannibaliser ?', 'Tennis, il calendario 2027: tutti i tornei del programma ATP e quando può tornare in campo Jannik Sinner']) assert.ok(!relevant(item(t), n), t);
  for (const t of ['Jannik Sinner gewinnt Internazionali', 'Jannik Sinner beats Carlos Alcaraz in Monte-Carlo', 'Jannik Sinner: Titel bei den Internazionali BNL d’Italia', 'Jannik Sinner vor Rückkehr: Tour de France der Gefühle']) assert.ok(relevant(item(t), n), t);
});
