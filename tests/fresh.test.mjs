import test from 'node:test';
import assert from 'node:assert/strict';
import { learn, newsConfig, resolve } from '../config/teams.mjs';
import { fitZones, identify, pick, remember, sameClub } from '../scripts/lib/clubs.mjs';
import { chain, chores, failing, inspect, since, urgent } from '../scripts/lib/health.mjs';
import { relevant } from '../scripts/lib/news.mjs';
import { enough, idsOf, nextStep } from '../scripts/lib/season.mjs';
import { oldest } from '../scripts/lib/turn.mjs';

const now = Date.parse('2027-07-20T12:00:00Z');
const ago = (h) => new Date(now - h * 36e5).toISOString();
const games = (n, utc) => Array.from({ length: n }, () => ({ utc }));

test('Saisonwechsel: erst bei vollem Spielplan oder nahem Start', () => {
  assert.deepEqual(idsOf('uel{season}', 2027), ['uel2027', 'uel']);
  const old = { matches: games(380) };
  assert.ok(!enough([], old, now));
  assert.ok(!enough(games(9, '2027-08-20T18:00:00Z'), old, now));
  assert.ok(enough(games(9, '2027-07-24T18:00:00Z'), old, now));
  assert.ok(enough(games(380, '2027-08-20T18:00:00Z'), old, now));
});
test('Saisonwechsel: leerer Spielplan kostet zwei Abrufe am Tag, danach geht es in Schritten', () => {
  const rounds = [1, 2, 3, 4, 5, 6];
  assert.deepEqual(nextStep({ matches: [], roundsAt: {} }, rounds, now).rounds, [1]);
  assert.deepEqual(nextStep({ matches: [], roundsAt: {}, askedAt: ago(3) }, rounds, now).rounds, []);
  assert.deepEqual(nextStep({ matches: [1], roundsAt: { 1: 'x' }, askedAt: ago(0) }, rounds, now).rounds, [2, 3, 4, 5]);
  const full = Object.fromEntries(rounds.map((r) => [r, 'x']));
  assert.deepEqual(nextStep({ matches: [1], roundsAt: full, askedAt: ago(3) }, rounds, now), { rounds: [] });
  assert.ok(nextStep({ matches: [1], roundsAt: full, askedAt: ago(30) }, rounds, now).restart);
});

const league = (key, sport, season, teams, more) => ({ key, name: key, sport, season, teams, ...more });
const club = (slug, name = slug) => ({ slug, name, short: name, colors: ['#111111', '#FFFFFF'] });
test('Aufsteiger: bekannte behalten ihr Kürzel, neue kommen mit Logo und Farben dazu', async () => {
  const clubs = remember([], [league('bl3', 'football', 2026, [club('1860', 'TSV 1860 München'), club('villarreal', 'FC Villarreal')]), league('bbl', 'basketball', 2026, [club('ratiopharm-ulm', 'ratiopharm ulm')])]);
  learn(clubs);
  const asked = [];
  const fetch = async (u) => {
    const q = decodeURIComponent(u.split('t=')[1]);
    asked.push(q);
    return { teams: q === 'SV Testhausen' ? [{ strSport: 'Soccer', strGender: 'Male', strTeam: 'Testhausen', strBadge: 'https://x/b.png', strColour1: '#aa0000', strWebsite: 'www.test.de' }, { strSport: 'Handball', strTeam: 'Testhausen' }]
      : q === 'FC Villareal' ? [{ strSport: 'Soccer', strGender: 'Male', strTeam: 'Villarreal', strTeamAlternate: 'FC Villareal' }] : null };
  };
  const names = ['1860 Munich', 'FC Villareal', 'SV Testhausen', 'SSV Ulm'].map((name) => ({ name, icon: 'https://x/i.png' }));
  await identify({ key: 'bl3', sport: 'football' }, names, clubs, ago(0), { left: 20 }, { fetch, wait: async () => {} });
  assert.ok(!asked.includes('1860 Munich'));
  assert.equal(resolve('FC Villareal', '', 'football').slug, 'villarreal');
  const neu = clubs.find((c) => c.slug === 'sv-testhausen');
  assert.deepEqual([neu.logo, neu.colors, neu.links[0].url], ['https://x/b.png', ['#AA0000', '#FFFFFF'], 'https://www.test.de']);
  assert.equal(resolve('Testhausen', '', 'football').slug, 'sv-testhausen');
  assert.equal(resolve('SSV Ulm', '', 'football').slug, 'ssv-ulm');
  await assert.rejects(identify({ key: 'bl3', sport: 'football' }, [{ name: 'Noch Einer' }], clubs, ago(0), { left: 0 }, { fetch }));
});
test('Gleicher Name in zwei Sportarten und bei den Frauen', () => {
  learn([{ ...club('sv-beispiel', 'SV Beispiel'), kind: 'football', names: ['SV Beispiel'] }]);
  assert.equal(resolve('SV Beispiel', '', 'football').slug, 'sv-beispiel');
  assert.equal(resolve('SV Beispiel', '', 'handball').slug, 'sv-beispiel-handball');
  assert.deepEqual([resolve('SV Beispiel', '', 'women').slug, resolve('SV Beispiel', '', 'women').name], ['sv-beispiel-frauen', 'SV Beispiel Frauen']);
});
test('Namen vergleichen: nur sichere Treffer', () => {
  const known = [['tsv aubstadt', 'aubstadt'], ['manchester united', 'man-united'], ['1. fc köln', 'koeln'], ['1. fc nürnberg ii', 'nuernberg-ii'], ['storhamar hockey', 'storhamar']];
  assert.equal(sameClub('Aubstadt', known), 'aubstadt');
  assert.equal(sameClub('Storhamar Ishockey', known), 'storhamar');
  for (const n of ['Manchester City', 'Viktoria Köln', '1. FC Nürnberg']) assert.equal(sameClub(n, known), null, n);
  assert.equal(pick({ name: 'SV Ulm', kind: 'football' }, [{ strSport: 'Basketball', strTeam: 'Ulm' }]), null);
});
test('Neuer Verein, der nur nach seiner Stadt heißt: News brauchen die Sportart', () => {
  const c = { ...club('kornburg', 'Kornburg'), kind: 'football', names: ['Kornburg'] };
  learn([c]);
  const cfg = newsConfig(c);
  const hit = (title) => relevant({ title, text: '', url: 'https://a.de/1' }, cfg);
  assert.ok(hit('Kornburg gewinnt in der Regionalliga'));
  assert.ok(!hit('Straße in Kornburg gesperrt'));
});
test('Zonen am Tabellenende rutschen mit der Zahl der Vereine', () => {
  const cfg = { size: 19, zones: [{ to: 1 }, { to: 15 }, { to: 17 }, { to: 19 }], goals: [{ to: 1 }, { from: 18, to: 19 }] };
  assert.deepEqual(fitZones(cfg, 18), { zones: [{ to: 1 }, { to: 14 }, { to: 16 }, { to: 18 }], goals: [{ to: 1 }, { from: 17, to: 18 }] });
  assert.equal(fitZones(cfg, 19).zones, cfg.zones);
});
test('Reihenfolge: wer am längsten wartet, Fehlversuche zählen mit', async () => {
  const files = { a: { updatedAt: ago(1) }, b: { updatedAt: ago(9), triedAt: ago(0) }, c: null, d: { updatedAt: ago(5) } };
  assert.deepEqual(await oldest(Object.keys(files), 2, async (k) => files[k]), ['c', 'd']);
});

test('Prüfung: meldet Stillstand, aber keine kurzen Aussetzer', () => {
  const cfg = { key: 'del', name: 'DEL' };
  const match = (h, status) => ({ utc: ago(h), status, roundName: '1. Spieltag' });
  const input = (over) => ({ leagues: [{ cfg, data: { updatedAt: ago(0), season: 2026, matches: [], ...over } }], series: [], news: [], stats: null, players: { updatedAt: ago(0) } });
  assert.deepEqual(inspect(input(), now), []);
  assert.equal(inspect(input({ updatedAt: ago(7) }), now)[0].key, 'liga-del');
  assert.equal(inspect(input({ matches: [match(30, 'postponed'), match(30, 'postponed'), match(30, 'postponed'), match(30, 'final')] }), now)[0].key, 'ergebnisse-del');
  const p = [{ key: 'x', after: 12, text: '' }];
  assert.equal(urgent(since(p, null, now), now).length, 0);
  assert.equal(urgent(since(p, [{ key: 'x', since: ago(13) }], now), now).length, 1);
});
test('Nachzutragen: beendetes Turnier', () => {
  const cup = { cfg: { name: 'WM', cup: true, season: 2027 }, data: { cup: { matches: [{ utc: ago(24 * 40) }] } } };
  assert.equal(chores({ leagues: [], series: [cup], clubs: [], catalog: new Set(), logos: {} }, now).length, 1);
});
test('Wächter: startet neu, ohne im Kreis zu laufen', () => {
  const run = (from, to, status, conclusion) => ({ run_started_at: ago(from), updated_at: ago(to), status, conclusion });
  const ended = run(0.5, 0.45, 'completed', 'success');
  assert.equal(chain([ended], [run(0.4, 0, 'waiting')], now), 'ok');
  assert.equal(chain([ended], [run(9, 9, 'waiting')], now), 'data');
  assert.equal(chain([ended], [], now), 'data');
  assert.equal(chain([run(0.1, 0.05, 'completed', 'failure')], [], now), 'takt');
  const quick = run(0.2, 0.19, 'completed', 'failure');
  assert.equal(chain([ended], [quick, quick], now), 'gate');
  assert.ok(failing([1, 2, 3].map(() => run(1, 1, 'completed', 'failure'))) && !failing([ended, ended, ended]));
});
