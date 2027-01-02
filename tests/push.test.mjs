import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as wc } from 'node:crypto';
import { fromRound } from '../src/lib/sportsdb.ts';
import { pushMatches, pushNews } from '../scripts/lib/push.mjs';
import { awake, due, freshNews, gameNote, newsNote, readDevice, step } from '../worker/push/core.js';
import { authorize, decode, encode, newKeys, seal } from '../worker/push/webpush.js';

const NOW = Date.parse('2027-01-02T19:30:00Z');
const game = { id: 'o1', utc: '2027-01-02T19:00:00Z', h: 'aev', a: 'schwenningen', hn: 'Augsburg', an: 'Schwenningen', sport: 'hockey', goals: true, status: 'scheduled', hs: null, as: null };
const all = { slugs: ['aev'], goals: true, results: true, news: true };
const live = (hs, as, goals = []) => ({ status: 'live', hs, as, goals });

test('Verschlüsselung ergibt das Beispiel aus RFC 8291', async () => {
  const pub = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
  const raw = decode(pub);
  const jwk = { kty: 'EC', crv: 'P-256', x: encode(raw.slice(1, 33)), y: encode(raw.slice(33)) };
  const ec = { name: 'ECDH', namedCurve: 'P-256' };
  const own = {
    publicKey: await wc.subtle.importKey('jwk', jwk, ec, true, []),
    privateKey: await wc.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, ec, true, ['deriveBits']),
  };
  const out = await seal('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, own, decode('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(encode(out), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('Ausweis: gültige Unterschrift, richtiger Empfänger, unter 24 Stunden', async () => {
  const keys = await newKeys();
  const [, t, k] = (await authorize('https://web.push.apple.com/abc', keys, 'https://a.de/', NOW)).match(/^vapid t=(.+), k=(.+)$/);
  const [h, p, s] = t.split('.');
  const raw = decode(k);
  const key = await wc.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await wc.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, decode(s), new TextEncoder().encode(`${h}.${p}`)));
  const claims = JSON.parse(Buffer.from(p, 'base64url'));
  assert.deepEqual([claims.aud, claims.exp - NOW / 1000], ['https://web.push.apple.com', 43200]);
});
test('Anmeldung: nur echte Push-Dienste und gültige Schlüssel', () => {
  const d = { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }, slugs: ['aev', 'aev', '../x'], goals: true };
  const ok = (x) => readDevice(JSON.stringify({ ...d, ...x }));
  assert.deepEqual([ok({}).slugs, ok({}).goals, ok({}).news], [['aev'], true, false]);
  for (const endpoint of ['https://evil.de/x', 'http://web.push.apple.com/x', 'https://web.push.apple.com.evil.de/x', 'https://web.push.apple.com:81/x']) assert.equal(ok({ endpoint }), null);
  assert.equal(ok({ keys: { p256dh: 'x', auth: 'y' } }), null);
  assert.equal(readDevice('kaputt'), null);
  assert.deepEqual(readDevice('{"endpoint":"https://web.push.apple.com/x","off":true}'), { endpoint: 'https://web.push.apple.com/x', off: true });
});
test('Tor, Endstand und Korrektur: je Ereignis genau eine Meldung', () => {
  const goal = { side: 'home', name: 'Sean Malone', minute: 31, hs: 1, as: 0, note: null };
  let { state, event } = step(undefined, game, NOW);
  assert.equal(event, undefined);
  const play = (m) => { const r = step(state, { ...game, ...m }, NOW); state = r.state; return r.event && gameNote(all, game, { ...game, ...m }, r.event); };
  assert.equal(play(live(0, 0)), undefined); // Anpfiff
  const first = play(live(1, 0, [goal]));
  assert.deepEqual([first.title, first.body, first.url, first.tag], ['Augsburg 1:0 Schwenningen', 'Tor für Augsburg: Sean Malone, 31. Minute', '#/aev/spiel/o1', 'o1']);
  assert.equal(play(live(1, 0, [goal])), undefined);
  assert.equal(play(live(1, 1, [goal])).body, 'Tor für Schwenningen'); // Schütze noch nicht eingetragen
  assert.equal(play(live(1, 0, [goal])), undefined); // zurückgenommen
  assert.equal(play({ status: 'scheduled' }), undefined); // älterer Stand aus dem Datenlauf
  assert.equal(play({ status: 'final', hs: 2, as: 1, decided: 'SO' }).body, 'Endstand nach Penaltyschießen');
  assert.equal(play({ status: 'final', hs: 2, as: 1 }), undefined);
  assert.equal(play(live(3, 1)), undefined);
});
test('Nur Gewünschtes, und beim Einschalten nichts Altes', () => {
  const end = { ...game, status: 'final', hs: 3, as: 2, decided: null };
  assert.equal(step(undefined, end, NOW).event, undefined);
  const { event } = step([1, 2, 2], end, NOW);
  assert.equal(gameNote({ ...all, results: false }, game, end, event).body, 'Tor');
  assert.equal(gameNote({ ...all, goals: false, results: false }, game, end, event), null);
  assert.equal(gameNote({ ...all, slugs: ['1860'] }, game, end, event), null);
  // Ohne Zwischenstände ist der Endstand kein Tor.
  const late = step([0, null, null], end, NOW).event;
  assert.equal(gameNote({ ...all, results: false }, game, end, late), null);
  assert.equal(gameNote(all, game, end, late).body, 'Endstand');
  assert.equal(step([1, 0, 0], end, NOW + 864e5).event, undefined); // am nächsten Tag nachgetragen
});
test('Abfrage nur für verfolgte laufende Spiele', () => {
  const s = { ...game, id: 's2', src: 'r1' };
  const ids = (now, states = {}) => due([game, s, { ...s, id: 's4' }, { ...game, id: 'o3', h: 'x', a: 'y' }], states, new Set(['aev']), now).map((m) => m.id);
  const at = (min) => Date.parse(game.utc) + min * 60e3;
  assert.deepEqual([ids(at(-2)), ids(at(0)), ids(at(1)), ids(at(0), { o1: [2, 1, 0] }), ids(at(400))], [[], ['o1', 's4'], ['o1'], ['s4'], []]);
});
test('TheSportsDB: Zwischenstand, Spielende, und Ende nach drei Stunden', () => {
  const e = (status, home, min = 60, sport = 'Soccer') => ({ idEvent: '7', strSport: sport, strTimestamp: new Date(NOW - min * 60e3).toISOString().slice(0, 19), intHomeScore: home, intAwayScore: home && '0', strStatus: status });
  const read = (...a) => fromRound([e(...a)], NOW).map((m) => [m.id, m.hs, m.as, m.status, m.decided]);
  assert.deepEqual(read('1H', '1'), [['s7', 1, 0, 'live', null]]);
  assert.deepEqual([read('NS', null), read('1H', null), read('PST', '1')], [[], [], []]);
  assert.deepEqual([read('FT', '1')[0][3], read('AP', '1')[0][4]], ['final', 'SO']);
  assert.deepEqual([read('2H', '1', 179)[0][3], read('2H', '1', 181)[0][3], read('P3', '1', 181, 'Ice Hockey')[0][3]], ['live', 'final', 'live']);
});
test('News: erst merken, dann nur Neues melden', () => {
  const a = { t: 'A', s: 'kicker', k: ['a'] }, b = { t: 'B', s: 'tz', k: ['b'] }, c = { t: 'C', s: 'AZ', k: ['c'] };
  let r = freshNews({}, { aev: [a] }, NOW);
  assert.equal(r.fresh.size, 0);
  // Dieselbe Meldung mit einem weiteren Medium an der Spitze ist nicht neu.
  r = freshNews(r.seen, { aev: [c, b, { ...a, k: ['z', 'a'] }] }, NOW);
  assert.deepEqual(r.fresh.get('aev').map((i) => i.t), ['C', 'B']);
  assert.equal(newsNote('aev', 'Augsburger Panther', r.fresh.get('aev')).body, 'C\nund 1 weitere');
  r = freshNews(r.seen, { aev: [c, b, { ...a, k: ['z'] }] }, NOW);
  assert.equal(r.fresh.size, 0);
  assert.deepEqual([awake(Date.parse('2027-01-02T05:59:00Z')), awake(Date.parse('2027-01-02T06:00:00Z')), awake(Date.parse('2027-07-02T20:00:00Z'))], [false, true, false]);
});
test('push.json: nur nahe Spiele und frische Artikel', () => {
  const m = (id, utc, status = 'scheduled') => ({ id, utc, status, home: 'aev', away: 'b', hs: null, as: null, decided: null });
  const league = { sport: 'hockey', teams: [{ slug: 'aev', short: 'Augsburg' }, { slug: 'b', short: 'B' }], matches: [m('o1', game.utc), m('o2', '2027-02-02T19:00:00Z'), m('o3', game.utc, 'postponed')] };
  assert.deepEqual(pushMatches([league], NOW).map((x) => [x.id, x.hn, x.src]), [['o1', 'Augsburg', undefined]]);
  const item = (url, date, kind = 'article') => ({ url, date, kind, title: 'T', source: 'S' });
  const list = pushNews([item('https://www.a.de/1?id=5', '2027-01-02T19:00:00Z'), item('http://a.de/1?id=5', '2027-01-02T18:00:00Z'), item('https://a.de/2', '2027-01-01T19:00:00Z'), item('https://a.de/3', '2027-01-02T19:00:00Z', 'video')], NOW);
  assert.equal(list.length, 2);
  assert.deepEqual(list[0].k, list[1].k);
});
