import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pick, sourceList } from '../scripts/lib/sources.mjs';
import { relevant } from '../scripts/lib/news.mjs';
import { newsConfig, resolve } from '../config/teams.mjs';

test('Quellenliste übersteht JSON, Vereinsprüfung bleibt gleich', () => {
  const { sources, rule } = JSON.parse(JSON.stringify(sourceList(newsConfig(resolve('TSV 1860 München')), [{ url: 'https://a.de/rss', source: 'A' }])));
  assert.ok(sources.at(-1).url === 'https://a.de/rss' && sources.some((s) => s.video) && sources.every((s) => s.url.startsWith('https://')));
  const re = (p) => p && new RegExp(...p);
  const match = { strong: re(rule.strong), weak: re(rule.weak), context: re(rule.context), hosts: rule.hosts };
  const hit = (title) => relevant({ title, url: 'https://a.de/1' }, match);
  assert.deepEqual([hit('TSV 1860 München siegt'), hit('TSV 1860 Rosenheim siegt')], [true, false]);
});
test('Auswahl: Hauptbegriff, zwei weitere reihum, alle Feeds', () => {
  const s = [{ bing: true }, { bing: true }, { bing: true }, { bing: true }, {}, {}];
  assert.deepEqual([pick(s, 0), pick(s, 1)], [[0, 1, 2, 4, 5], [0, 3, 1, 4, 5]]);
  assert.deepEqual(pick([{ bing: true }, {}], 7), [0, 1]);
});

const worker = async () => {
  const code = (await readFile('worker/index.js', 'utf8')).replace("import { DurableObject } from 'cloudflare:workers';", 'class DurableObject {}');
  const { default: app, Gate } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
  const gate = new Gate();
  return (path, init) => app.fetch(new Request(`https://w.dev${path}`, init), { GATE: { idFromName: () => 1, get: () => gate } });
};
test('Zwischenstelle: nur bekannte Quellen, höchstens einmal pro Minute, mit Obergrenze', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    if (url.endsWith('/aev.json')) return new Response(JSON.stringify({ sources: Array.from({ length: 40 }, (_, i) => ({ url: `https://b.de/${i}`, bing: true })) }));
    return url.startsWith('https://b.de/') ? new Response('ok') : new Response('', { status: 404 });
  });
  const ask = await worker();
  const [a, b] = await Promise.all([ask('/aev/0'), ask('/aev/0')]);
  assert.deepEqual([a.status, await a.text(), await b.text(), calls.length], [200, 'ok', 'ok', 2]);
  for (const [path, init] of [['/aev/99'], ['/gibtsnicht/0'], ['/aev/https://x.de'], ['/aev/0', { method: 'POST' }]]) assert.equal((await ask(path, init)).status, 404);
  t.mock.timers.tick(59e3);
  await ask('/aev/0');
  assert.equal(calls.filter((u) => u === 'https://b.de/0').length, 1);
  t.mock.timers.tick(2e3);
  await ask('/aev/0');
  assert.equal(calls.filter((u) => u === 'https://b.de/0').length, 2);
  const codes = [];
  for (let i = 1; i < 40; i++) codes.push((await ask(`/aev/${i}`)).status);
  assert.deepEqual([codes.filter((c) => c === 200).length, codes.at(-1)], [29, 429]);
});
test('Zwischenstelle nennt den Grund, wenn eine Quelle ausfällt', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => (url.endsWith('/aev.json') ? new Response('{"sources":[{"url":"https://b.de/0"}]}') : new Response('', { status: 403 })));
  const res = await (await worker())('/aev/0');
  assert.deepEqual([res.status, res.headers.get('X-Grund')], [502, '403']);
});
