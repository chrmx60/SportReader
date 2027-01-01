/**
 * Statistiken der DEL: lädt neue Spiele aus den Spieldaten der Liga und schreibt
 *   players/del.json       Spieler mit ID, Verein, Position, Geburtstag
 *   stats/del.json         Summen je Spieler, Torwart, Reihe und Team (Saison, Heim, Auswärts, letzte zehn)
 *   log/del/<verein>.json  dieselben Zeilen Spiel für Spiel
 *   game/del/<tag>-<heim>.json  ein Spiel für die Spielseite: Tore, Verlauf, Werte beider Teams
 *   shots/del.json         Schusskarte je Spieler und Team: Versuche und Tore pro Feld
 *   stats|players|shots/del-<jahr>.json  dasselbe für abgeschlossene Saisons, einmal berechnet
 *   career/del.json        Summen der heutigen Spieler aus allen Saisons
 * Das Format beschreibt docs/statistik-daten.md.
 */
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { save } from './lib/save.mjs';
import { get } from './lib/http.mjs';
import { GAME, GOALIE, LINE, SKATER, TEAM, pack, processGame, sum } from './lib/del.mjs';
import { learn, resolve } from '../config/teams.mjs';
import { teamValues } from '../src/lib/teamstats.ts';

const OUT = process.env.DATA_DIR ?? 'public/data';
const SRC = 'https://s3.dualstack.eu-west-1.amazonaws.com/de.hokejovyzapis.cz';
const now = Date.now();
const d = new Date(now);
let current = (d.getUTCMonth() >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);
const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const write = (f, x) => save(`${OUT}/${f}`, JSON.stringify(x));
for (const dir of ['players', 'stats', 'log/del', 'game/del', 'shots', 'career']) await mkdir(`${OUT}/${dir}`, { recursive: true });

learn(await read('clubs.json'));

const pid = (id) => `del-${id}`;
const POS = { GK: 'G', DE: 'D', FO: 'F' };
const slugOf = (t) => resolve(t.name, '', 'hockey').slug;
const load = (path, opt) => get(`${SRC}/${path}.json`, { tries: 3, ...opt });
async function pool(list, size, job) {
  const todo = [...list];
  await Promise.all(Array.from({ length: size }, async () => { while (todo.length) await job(todo.shift()); }));
}

/** Werte aus den Ergebnissen. In der laufenden Saison rechnet die App sie selbst aus dem Spielplan. */
function past(teams, done) {
  const list = teams.map((t) => resolve(t.name, '', 'hockey'));
  const league = { sport: 'hockey', teams: list, matches: done.map((m) => ({
    home: slugOf(m.home), away: slugOf(m.guest), hs: m.results.score.final.score_home, as: m.results.score.final.score_guest,
    decided: m.results.shooting ? 'SO' : m.results.extra_time ? 'OT' : null, status: 'final', roundName: 'Spieltag', utc: m.start_date, goals: [],
  })).sort((a, b) => a.utc.localeCompare(b.utc)) };
  const results = Object.fromEntries(['all', 'home', 'away', 'last10'].map((split) => [split, Object.fromEntries(list.map((t) => [t.slug, teamValues(league, t.slug, split)]))]));
  return { teams: list.map(({ slug, name, short, colors }) => ({ slug, name, short, colors })), results };
}

async function build(season, archive) {
  const name = archive ? `del-${season}` : 'del';
  const { matches } = await load(`league-matches/${season}/1`);
  const teams = [...new Map(matches.flatMap((m) => [m.home, m.guest]).map((t) => [t.id, t])).values()];
  const done = matches.filter((m) => m.status === 'AFTER_MATCH');

  const logs = {};
  let maps = archive ? null : await read('shots/del.json');
  if (maps?.season !== season) maps = { season, done: [], p: {}, t: {}, a: {} };
  for (const t of teams) {
    const slug = slugOf(t);
    const old = archive ? null : await read(`log/del/${slug}.json`);
    const valid = old?.season === season && maps.done.length && JSON.stringify(old.cols) === JSON.stringify(SKATER);
    logs[slug] = valid ? old.games : {};
  }

  /* Neue Spiele laden. Frische Spiele nach sechs Stunden noch einmal, weil die Liga Tore nachträglich umschreibt. */
  const gameFile = (m) => `${m.start_date.slice(0, 10)}-${slugOf(m.home)}.json`;
  const have = new Set(await readdir(`${OUT}/game/del`));
  const fresh = (m) => {
    if (!archive && !have.has(gameFile(m))) return true;
    const at = Date.parse(logs[slugOf(m.home)][m.id]?.at ?? '') || 0;
    const end = Date.parse(`${(m.real_end_date ?? m.start_date).replace(' ', 'T')}Z`);
    return !at || (now - end < 3 * 864e5 && now - at > 6 * 36e5);
  };
  const todo = done.filter(fresh);
  let failed = 0;
  await pool(todo, 4, async (m) => {
    try {
      const g = `matches/${m.id}`;
      const [viz, events, header, goalies, shifts, hp, gp, ht, gt] = await Promise.all([
        load(`visualization/shots/${m.id}`), load(`${g}/period-events`), load(`${g}/game-header`), load(`${g}/top-goalies`),
        load(`${g}/shiftsSC`, { tries: 1 }).catch(() => null),
        load(`${g}/team-stats/${m.home.id}`), load(`${g}/team-stats/${m.guest.id}`),
        load(`match-detail/team-stats/${m.id}/${m.home.id}`), load(`match-detail/team-stats/${m.id}/${m.guest.id}`),
      ]);
      const r = processGame({ match: m, shots: viz.match.shots, events, header, goalies, shifts, home: { players: hp, team: ht }, guest: { players: gp, team: gt } });
      const rows = (o, cols) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, pack(v, cols)]));
      for (const s of ['home', 'guest']) {
        const slug = slugOf(m[s]);
        const f = m.results.score.final;
        logs[slug][m.id] = {
          at: d.toISOString(), date: m.start_date.slice(0, 10), home: s === 'home', opp: slugOf(m[s === 'home' ? 'guest' : 'home']),
          gf: s === 'home' ? f.score_home : f.score_guest, ga: s === 'home' ? f.score_guest : f.score_home,
          decided: m.results.shooting ? 'SO' : m.results.extra_time ? 'OT' : null,
          t: pack(r[s].team, TEAM), p: rows(r[s].players, SKATER), k: rows(r[s].goalies, GOALIE), l: rows(r[s].lines, LINE),
        };
        if (!maps.done.includes(m.id)) for (const [key, cells] of Object.entries(r[s].map)) {
          const target = key === 't' || key === 'a' ? (maps[key][slug] ??= {}) : (maps.p[pid(key)] ??= {});
          for (const [c, [n, g]] of Object.entries(cells)) target[c] = [(target[c]?.[0] ?? 0) + n, (target[c]?.[1] ?? 0) + g];
        }
      }
      if (!archive) {
        const names = new Map([...hp, ...gp].map((p) => [p.id, p]));
        const people = (o, cols) => Object.entries(o).map(([id, v]) => ({ id: pid(id), name: names.get(Number(id))?.name, pos: POS[names.get(Number(id))?.position] ?? 'F', v: pack(v, cols) }));
        const team = (s) => ({ t: pack(r[s].team, TEAM), p: people(r[s].players, GAME), k: people(r[s].goalies, GOALIE) });
        const goals = r.course.goals.map((x) => ({ ...x, by: x.by && { ...x.by, id: pid(x.by.id) }, assists: x.assists.map((a) => a.name) }));
        await write(`game/del/${gameFile(m)}`, { scale: null, venue: header.stadium || null, crowd: header.numberOfViewers || null, xg: r.course.xg, goals, cols: { t: TEAM, p: GAME, k: GOALIE }, home: team('home'), away: team('guest') });
      }
      if (!maps.done.includes(m.id)) maps.done.push(m.id);
    } catch (e) {
      failed++;
      console.warn(`Spiel ${m.id}: ${e.message}`);
    }
  });
  if (todo.length && failed === todo.length) throw new Error('Kein Spiel geladen');
  if (archive && failed > 2) throw new Error(`${season}: ${failed} Spiele fehlen`);

  /* Spieler: Stammdaten aus den Kadern der Vereine. */
  const people = new Map();
  const before = archive ? null : await read('players/del.json');
  if (todo.length || before?.season !== season) {
    for (const t of teams) {
      for (const p of await load(`league-team-stats/${season}/1/${t.id}`)) {
        const slug = slugOf(t);
        const last = Object.values(logs[slug]).filter((g) => g.p[p.id] || g.k[p.id]).map((g) => g.date).sort().at(-1) ?? '';
        if (people.has(p.id) && people.get(p.id).last_ >= last) continue;
        people.set(p.id, { last_: last, id: pid(p.id), name: p.name, first: p.firstname, last: p.surname, team: slug, no: p.jersey, pos: POS[p.position] ?? 'F', born: p.dateOfBirth,
          height: p.height || null, weight: p.weight || null, shoots: { left: 'L', right: 'R' }[p.stick] ?? null, nation: p.nationalityShort, birthplace: p.birthCountry || null });
      }
    }
    const players = [...people.values()].map(({ last_, ...p }) => p).sort((a, b) => a.last.localeCompare(b.last, 'de'));
    await write(`players/${name}.json`, { key: 'del', season, updatedAt: d.toISOString(), players });

    /* Summen. Ein Spieler mit Vereinswechsel bekommt beide Vereine in einer Zeile. */
    const games = Object.entries(logs).flatMap(([slug, g]) => Object.values(g).map((x) => ({ ...x, slug }))).sort((a, b) => a.date.localeCompare(b.date));
    const col = TEAM.indexOf('xgf'), en = TEAM.indexOf('eng');
    const totalXg = games.reduce((a, g) => a + g.t[col], 0);
    const totalGoals = games.reduce((a, g) => a + g.t.slice(1, 4).reduce((x, y) => x + y, 0) - g.t[en], 0);
    const collect = (list, limit) => {
      const acc = { p: {}, k: {}, t: {} };
      for (const g of [...list].reverse()) {
        (acc.t[g.slug] ??= []).push(g.t);
        for (const kind of ['p', 'k']) for (const [id, row] of Object.entries(g[kind])) (acc[kind][pid(id)] ??= []).push(row);
      }
      for (const kind of ['p', 'k', 't']) for (const id in acc[kind]) acc[kind][id] = sum(acc[kind][id].slice(0, limit));
      return acc;
    };
    const lines = {};
    for (const [slug, g] of Object.entries(logs)) {
      const by = {};
      for (const x of Object.values(g)) for (const [k, row] of Object.entries(x.l)) (by[k] ??= []).push(row);
      lines[slug] = Object.entries(by).map(([k, r]) => ({ ids: k.split('-').map(pid), gp: r.length, v: sum(r) })).filter((l) => l.v[0] >= 1200).sort((a, b) => b.v[0] - a.v[0]);
    }
    const xgScale = Math.round((totalGoals / totalXg) * 1000) / 1000;
    for (const m of archive ? [] : done) {
      const game = await read(`game/del/${gameFile(m)}`);
      if (game && game.scale !== xgScale) await write(`game/del/${gameFile(m)}`, { ...game, scale: xgScale });
    }
    await write(`stats/${name}.json`, {
      key: 'del', season, updatedAt: d.toISOString(), games: games.length / 2, xgScale,
      cols: { p: SKATER, k: GOALIE, t: TEAM, l: LINE },
      splits: { all: collect(games), home: collect(games.filter((g) => g.home)), away: collect(games.filter((g) => !g.home)), last10: collect(games, 10) },
      lines,
      ...(archive && past(teams, done)),
    });
    await write(`shots/${name}.json`, maps);
    for (const slug in archive ? {} : logs) {
      await write(`log/del/${slug}.json`, { season, cols: SKATER, gcols: GOALIE, tcols: TEAM, lcols: LINE, games: logs[slug] });
    }
  }
  console.log(`DEL-Statistik ${season}: ${todo.length - failed} Spiele neu, ${done.length} gesamt`);
  return todo.length > 0;
}

/* Ab 2021/22 gibt es zu jedem Spiel Schüsse, Eiszeiten und Wechsel. Davor fehlt ein Teil. */
const FIRST = 2021;
// Im Sommer hat die neue Saison noch kein Ergebnis, dann bleibt die alte vorn.
if (!(await load(`league-matches/${current}/1`, { tries: 2 }).catch(() => ({ matches: [] }))).matches.some((m) => m.status === 'AFTER_MATCH')) current--;
const changed = await build(current, false);
const years = Array.from({ length: current - FIRST }, (_, i) => current - 1 - i);
const ready = [];
let budget = Number(process.env.ARCHIVE ?? 5); // rund 25 Sekunden je Saison, danach nie wieder
let added = false;
for (const y of years) {
  const old = await read(`stats/del-${y}.json`);
  if (JSON.stringify(old?.cols?.p) === JSON.stringify(SKATER)) { ready.push(y); continue; }
  if (budget-- <= 0) continue;
  try { await build(y, true); ready.push(y); added = true; } catch (e) { console.warn(e.message); }
}

/* Verlauf: nur Spieler der laufenden Saison, neueste Saison zuerst. */
if (changed || added || !(await read('career/del.json'))) {
  const now_ = new Set((await read('players/del.json')).players.map((p) => p.id));
  const seasons = [];
  for (const y of [current, ...ready]) {
    const suffix = y === current ? 'del' : `del-${y}`;
    const stats = await read(`stats/${suffix}.json`);
    const team = Object.fromEntries((await read(`players/${suffix}.json`)).players.map((p) => [p.id, p.team]));
    const keep = (rows) => Object.fromEntries(Object.entries(rows).filter(([id]) => now_.has(id)).map(([id, v]) => [id, { team: team[id], v }]));
    seasons.push({ season: y, xgScale: stats.xgScale, p: keep(stats.splits.all.p), k: keep(stats.splits.all.k) });
  }
  await write('career/del.json', { cols: { p: SKATER, k: GOALIE }, seasons });
}
