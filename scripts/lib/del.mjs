/** Rechnet die Rohdaten eines DEL-Spiels in Zeilen je Spieler, Torwart, Reihe und Team um. */
import { isSlot, place, xg } from './xg.mjs';

/* Spalten der Zeilen. Nur Zählwerte, damit sich Zeilen über beliebige Spiele addieren lassen. */
export const SKATER = ['gp', 'g', 'a1', 'a2', 'p5', 'ppg', 'ppa', 'shg', 'eng', 'gwg', 'plus', 'minus', 'pim', 'pen',
  'sog', 'miss', 'bkd', 'slot', 'ixg', 'blk', 'fow', 'fol', 'shifts', 'toi', 'toipp', 'toish',
  'toi5', 'cf', 'ca', 'sf', 'sa', 'xgf', 'xga', 'gf', 'ga', 'offtoi', 'offcf', 'offca', 'offxgf', 'offxga'];
export const GOALIE = ['gp', 'w', 'l', 'so', 'sa', 'ga', 'toi', 'xga', 'hdsa', 'hdga', 'qs'];
export const TEAM = ['gp', 'gf1', 'gf2', 'gf3', 'ga1', 'ga2', 'ga3', 'first', 'firstw', 'sog', 'soga', 'att', 'atta', 'slot', 'slota',
  'xgf', 'xga', 'toi5', 'cf5', 'ca5', 'sf5', 'sa5', 'xgf5', 'xga5', 'gf5', 'ga5', 'ppn', 'ppg', 'pps', 'pkn', 'ppga', 'shg', 'shga',
  'eng', 'enga', 'fow', 'fol', 'pim', 'blk', 'crowd'];
export const LINE = ['toi', 'cf', 'ca', 'xgf', 'xga', 'gf', 'ga'];
/** Was die Spielseite je Spieler zeigt */
export const GAME = ['g', 'a1', 'a2', 'plus', 'minus', 'pim', 'sog', 'slot', 'ixg', 'blk', 'fow', 'fol', 'toi', 'toipp', 'toish', 'cf', 'ca', 'xgf', 'xga'];

/** Schusskarte: Felder von 2 × 2 Metern in der Angriffshälfte, Feld = Spalte * 15 + Reihe. */
export const cell = (p) => Math.min(14, Math.floor(p.x / 2)) * 15 + Math.max(0, Math.min(14, Math.floor((p.y + 15) / 2)));

const zero = (cols) => Object.fromEntries(cols.map((c) => [c, 0]));
const round = (n) => Math.round(n * 100) / 100;
export const pack = (row, cols) => cols.map((c) => round(row[c]));
export const sum = (rows) => rows.reduce((a, r) => a.map((v, i) => round(v + r[i])));
const both = (o) => (o?.home ?? 0) + (o?.away ?? 0);

/**
 * raw: { match, shots, events, shifts, header, home: { players, team }, guest: { players, team }, goalies }
 * shifts darf fehlen. Dann bleiben alle Werte bei 5 gegen 5 auf null, auch deren Eiszeit.
 */
export function processGame(raw) {
  const { match } = raw;
  const sides = ['home', 'guest'];
  const ids = { home: match.home.id, guest: match.guest.id };
  const events = Object.values(raw.events).flat();
  const goals = events.filter((e) => e.type === 'goal' && e.data.balance !== 'GWS');
  const sideOf = (team) => (team === 'home' ? 'home' : 'guest');
  const other = (s) => (s === 'home' ? 'guest' : 'home');

  const out = {};
  const pos = new Map();
  const where = new Map();
  for (const s of sides) {
    out[s] = { players: {}, goalies: {}, lines: {}, team: zero(TEAM), map: {} };
    for (const p of raw[s].players) {
      pos.set(p.id, p.position);
      where.set(p.id, s);
      if (p.position === 'GK' || !p.statistics.timeOnIce) continue;
      const q = p.statistics;
      out[s].players[p.id] = { ...zero(SKATER), gp: 1, plus: q.positive, minus: q.negative, pim: q.penaltyMinutes,
        sog: both(q.shotsOnGoal), miss: q.shotsMissed, bkd: q.shotsBlocked, blk: q.blockedShotsByPlayer, fow: q.faceoffsWin, fol: q.faceoffsLosses,
        shifts: q.shifts, toi: q.timeOnIce, toipp: q.timeOnIcePP, toish: q.timeOnIceSH };
    }
  }
  const skater = (id) => out[where.get(id)]?.players[id];

  // Wer ist wann auf dem Eis?
  const shifts = (raw.shifts ?? []).filter((x) => x.endTime && where.has(x.player.id) && pos.get(x.player.id) !== 'GK')
    .map((x) => ({ id: x.player.id, side: where.get(x.player.id), from: x.startTime.time, to: x.endTime.time }));
  const onIce = (t) => {
    const r = { home: new Set(), guest: new Set() };
    for (const x of shifts) if (x.from < t && t <= x.to) r[x.side].add(x.id);
    return r;
  };
  const full = (ice) => ice.home.size === 5 && ice.guest.size === 5;
  const dressed = { home: Object.keys(out.home.players).map(Number), guest: Object.keys(out.guest.players).map(Number) };
  /** Eine Aktion bei 5 gegen 5 allen anrechnen, die auf dem Eis sind, und den übrigen als Zeit ohne sie. */
  const credit = (ice, by, kind, value) => {
    const names = { c: ['cf', 'ca'], s: ['sf', 'sa'], x: ['xgf', 'xga'], g: ['gf', 'ga'] }[kind];
    for (const s of sides) {
      const col = names[s === by ? 0 : 1];
      out[s].team[`${col}5`] += value;
      for (const id of dressed[s]) {
        if (ice[s].has(id)) out[s].players[id][col] += value;
        else if (kind === 'c' || kind === 'x') out[s].players[id][`off${col}`] += value;
      }
      if (kind !== 's') for (const key of units(ice[s])) line(s, key)[col] += value;
    }
  };
  const units = (set) => {
    const pick = (p) => [...set].filter((id) => pos.get(id) === p).sort((a, b) => a - b);
    const f = pick('FO'), d = pick('DE');
    return [f.length === 3 && f.join('-'), d.length === 2 && d.join('-')].filter(Boolean);
  };
  const line = (s, key) => (out[s].lines[key] ??= zero(LINE));

  // Eiszeit bei 5 gegen 5: zwischen zwei Wechselzeitpunkten ändert sich nichts.
  const cuts = [...new Set(shifts.flatMap((x) => [x.from, x.to]))].sort((a, b) => a - b);
  for (let i = 1; i < cuts.length; i++) {
    const ice = onIce(cuts[i]);
    if (!full(ice)) continue;
    const dt = cuts[i] - cuts[i - 1];
    for (const s of sides) {
      out[s].team.toi5 += dt;
      for (const id of dressed[s]) out[s].players[id][ice[s].has(id) ? 'toi5' : 'offtoi'] += dt;
      for (const key of units(ice[s])) line(s, key).toi += dt;
    }
  }

  // Wer steht im Tor?
  const keepers = { home: [], guest: [] };
  for (const e of events) if (e.type === 'goalkeeperChange') keepers[sideOf(e.data.team)].push([e.time, e.data.player?.playerId ?? null]);
  const keeperAt = (s, t) => keepers[s].filter(([from]) => from < t || from === 0).at(-1)?.[1] ?? null;
  for (const g of raw.goalies) {
    const s = g.teamId === ids.home ? 'home' : 'guest';
    if (!g.timeOnIce) continue;
    out[s].goalies[g.playerId] = { ...zero(GOALIE), gp: 1, w: g.wonMatches, l: g.lostMatches, so: g.zeros, sa: g.saves + g.goalsAgainst, ga: g.goalsAgainst, toi: g.timeOnIce };
  }

  const penalties = events.filter((e) => e.type === 'penalty' && [120, 300].includes(e.data.duration))
    .map(({ data: d }) => ({ side: sideOf(d.team), from: d.time.from.scoreboardTime, to: d.time.to.scoreboardTime }));
  const short = (s, t) => penalties.filter((p) => p.side === s && p.from < t && t <= p.to).length;
  const empty = (s, t) => goals.some((g) => g.data.en && sideOf(g.data.team) === s && Math.abs(g.time - t) <= 5);

  const blank = () => ({ sog: 0, att: 0, xg: 0, slot: 0, saves: 0, blk: 0 });
  const thirds = []; // dieselben Zählwerte je Drittel, Verlängerung als viertes
  const third = (t) => (thirds[t > 3600 ? 3 : Math.max(0, Math.ceil(t / 1200) - 1)] ??= { home: blank(), guest: blank() });
  const drawn = []; // nur für die Anzeige, wird nicht abgelegt
  const scoredAt = [];
  const chances = { home: [], guest: [] }; // erwartete Tore je angefangener Minute
  let last = null;
  for (const x of [...raw.shots].sort((a, b) => a.time - b.time)) {
    if (x.time >= 3900) continue; // Penaltyschießen
    const s = x.team_id === ids.home ? 'home' : 'guest';
    const r = x.match_shot_resutl_id; // 1 gehalten, 2 vorbei, 3 geblockt, 4 Tor
    const p = place(x.coordinate_x, x.coordinate_y, s === 'home');
    const pp = short(other(s), x.time) > short(s, x.time);
    const rebound = last?.s === s && x.time - last.t <= 3;
    last = { s, t: x.time };
    const en = r === 4 && empty(s, x.time);
    const value = r === 3 || en ? 0 : xg(p, { rebound, powerplay: pp });
    const slot = r !== 3 && !en && isSlot(p) ? 1 : 0;
    const own = out[s].team, opp = out[other(s)].team;
    own.att++; opp.atta++;
    own.xgf += value; opp.xga += value;
    const minute = Math.max(0, Math.ceil(x.time / 60) - 1);
    chances[s][minute] = (chances[s][minute] ?? 0) + value;
    const part = third(x.time);
    part[s].att++; part[s].xg += value; part[s].slot += slot;
    if (r === 1 || r === 4) part[s].sog++;
    if (r === 1) part[other(s)].saves++;
    if (r === 3) part[other(s)].blk++;
    own.slot += slot; opp.slota += slot;
    const me = skater(x.player_id);
    if (me) { me.ixg += value; me.slot += slot; }
    if (r === 1 || r === 4) { own.sog++; opp.soga++; }
    const keeper = out[other(s)].goalies[keeperAt(other(s), x.time)];
    if (keeper && !en) {
      keeper.xga += value;
      if (slot && r !== 2) { keeper.hdsa++; if (r === 4) keeper.hdga++; }
    }
    drawn.push({ time: x.time, side: s === 'home' ? 'home' : 'away', x: x.coordinate_x * 0.3, y: x.coordinate_y * 0.15, xg: round(value), result: r, by: [x.first_name, x.last_name].filter(Boolean).join(' ') });
    const ice = onIce(x.time);
    const even = full(ice);
    if (r === 4) scoredAt.push({ s, t: x.time, ice });
    if (even) { credit(ice, s, 'c', 1); credit(ice, s, 'x', value); if (r === 1 || r === 4) credit(ice, s, 's', 1); }
    if (r !== 3 && p.x > 0) {
      const c = cell(p);
      for (const [map, key] of [[out[s].map, 't'], [out[s].map, x.player_id], [out[other(s)].map, 'a']]) {
        const at = ((map[key] ??= {})[c] ??= [0, 0]);
        at[0]++;
        if (r === 4) at[1]++;
      }
    }
  }

  goals.sort((a, b) => a.time - b.time);
  const final = { home: goals.filter((g) => g.data.team === 'home').length };
  final.guest = goals.length - final.home;
  const tally = { home: 0, guest: 0 };
  const winner = final.home === final.guest ? null : final.home > final.guest ? 'home' : 'guest';
  for (const [i, g] of goals.entries()) {
    const d = g.data, s = sideOf(d.team), o = other(s);
    const own = out[s].team, opp = out[o].team;
    const period = Math.min(3, Math.ceil(g.time / 1200) || 1);
    if (g.time <= 3600) { own[`gf${period}`]++; opp[`ga${period}`]++; }
    if (i === 0) own.first = 1;
    if (d.en) { own.eng++; opp.enga++; }
    // Das Tor wird ein paar Sekunden nach dem Schuss eingetragen, dann wechseln schon alle.
    const ice = scoredAt.find((x) => x.s === s && Math.abs(x.t - g.time) <= 10)?.ice ?? onIce(g.time);
    const even = full(ice);
    if (even) credit(ice, s, 'g', 1);
    const me = skater(d.scorer?.playerId);
    const helpers = (d.assistants ?? []).map((a) => skater(a.playerId));
    if (me) {
      me.g++;
      if (d.balance.startsWith('PP')) me.ppg++;
      if (d.balance.startsWith('SH')) me.shg++;
      if (d.en) me.eng++;
      if (s === winner && tally[s] === final[o]) me.gwg++;
    }
    tally[s]++;
    helpers.forEach((h, k) => {
      if (!h) return;
      h[k ? 'a2' : 'a1']++;
      if (d.balance.startsWith('PP')) h.ppa++;
    });
    if (even) for (const q of [me, ...helpers]) if (q) q.p5++;
  }
  for (const e of events) if (e.type === 'penalty' && e.data.duration === 120) { const q = skater(e.data.disciplinedPlayer?.playerId); if (q) q.pen++; }

  // Das entscheidende Tor im Penaltyschießen zählt die Liga dem Schützen, nicht dem Team in Drittel drei.
  for (const e of events) if (e.type === 'goal' && e.data.balance === 'GWS') { const q = skater(e.data.scorer?.playerId); if (q) { q.g++; q.gwg++; } }

  const end = match.results.score.final;
  for (const s of sides) {
    const t = out[s].team, q = raw[s].team, o = raw[other(s)].team;
    const won = s === 'home' ? end.score_home > end.score_guest : end.score_guest > end.score_home;
    Object.assign(t, { gp: 1, firstw: t.first && won ? 1 : 0, ppn: q.ppCount, ppg: q.ppGoals, pps: q.powerPlaySeconds, pkn: q.shCount, ppga: o.ppGoals, shg: q.shGoals, shga: o.shGoals,
      fow: q.faceOffsWon, fol: o.faceOffsWon, pim: q.penaltyMinutes, blk: o.shotsBlocked, crowd: s === 'home' ? raw.header.numberOfViewers ?? 0 : 0 });
    for (const k of Object.values(out[s].goalies)) if (k.toi >= 1800 && k.sa) k.qs = k.sa - k.ga >= k.sa * 0.9 ? 1 : 0;
    for (const [key, l] of Object.entries(out[s].lines)) if (l.toi < 30) delete out[s].lines[key];
  }

  /* Für die Spielseite: aufsummierte erwartete Tore nach jeder Minute und die Tore mit Vorlagen. */
  const minutes = Math.max(60, ...goals.map((g) => Math.ceil(g.time / 60)), chances.home.length, chances.guest.length);
  const name = (q) => ({ id: q.playerId, name: [q.name, q.surname].filter(Boolean).join(' ') });
  const climb = (s) => { let at = 0; return Array.from({ length: minutes }, (_, i) => round(at += chances[s][i] ?? 0)); };
  /* Bullys, Strafen und Überzahl je Drittel zählt die Liga selbst. */
  const league = (s, i) => { const q = raw[s].team.periods?.[i === 3 ? 'overtime' : i + 1]; return { fow: q?.faceOffsWon ?? 0, pim: q?.penaltyMinutes ?? 0, ppn: q?.ppCount ?? 0, ppg: q?.ppGoals ?? 0 }; };
  const last3 = Math.max(0, ...events.filter((e) => e.time >= 0).map((e) => (e.time > 3600 ? 3 : Math.max(0, Math.ceil(e.time / 1200) - 1))));
  const parts = Array.from({ length: Math.max(thirds.length, last3 + 1) }, (_, i) => {
    const t = thirds[i] ?? { home: blank(), guest: blank() };
    const side = (s) => ({ ...t[s], xg: round(t[s].xg), ...league(s, i) });
    return { home: side('home'), away: side('guest') };
  });
  const sideName = (t) => (t === 'home' ? 'home' : 'away');
  const more = events.flatMap(({ time, type, data: d }) => (
    type === 'timeout' ? [{ time, kind: 'timeout', side: sideName(d.team), name: null }]
      : type === 'goalkeeperChange' && time > 0 ? [{ time, kind: d.player ? 'in' : 'out', side: sideName(d.team), name: name(d.player ?? d.outgoingGoalkeeper ?? {}).name || null }]
      : type === 'shootout' ? [{ time: 3900 + d.order, kind: d.scored ? 'hit' : 'miss', side: sideName(d.team), name: d.scorer ? name(d.scorer).name : null }] : []));
  const course = {
    more, shots: drawn,
    parts,
    penalties: events.filter((e) => e.type === 'penalty').map(({ time, data: d }) => ({
      time, side: d.team === 'home' ? 'home' : 'away', by: d.disciplinedPlayer ? name(d.disciplinedPlayer) : null,
      min: d.duration / 60, shot: !!d.shooting, code: d.codename ?? null,
      served: d.replacedPlayer ? name(d.replacedPlayer).name : null,
      ...(d.shooting && { taken: penaltyShot(raw, ids.home, events, time, d.team) }),
    })),
    xg: { home: climb('home'), away: climb('guest') },
    goals: goals.map(({ time, data: g }) => ({
      time, side: g.team === 'home' ? 'home' : 'away', by: g.scorer ? name(g.scorer) : null, assists: (g.assistants ?? []).map(name),
      kind: g.en ? 'EN' : g.shooting ? 'PS' : g.balance.startsWith('PP') ? 'PP' : g.balance.startsWith('SH') ? 'SH' : null,
    })),
  };
  return { ...out, course };
}

export const pid = (id) => `del-${id}`;
export const POS = { GK: 'G', DE: 'D', FO: 'F' };
const own = (q) => q && { ...q, id: pid(q.id) };

/** Steigt, wenn die Spielseite neue Angaben braucht. Dann lädt der Datenlauf alle Spiele der Saison einmal neu. */
export const FORM = 2;

/* Ausgang eines Penaltyschusses. Die Strafe nennt ihn nicht: Ein Treffer steht als Tor mit „PS“ daneben, sonst zählt der Schuss des Gegners in derselben Sekunde. null: noch offen. */
function penaltyShot(raw, homeId, events, time, against) {
  const full = (q) => [q.name, q.surname].filter(Boolean).join(' ') || null;
  const goal = events.find((e) => e.type === 'goal' && e.data.balance === 'PS' && e.data.team !== against && Math.abs(e.time - time) <= 5);
  if (goal) return { scored: true, by: goal.data.scorer ? full(goal.data.scorer) : null };
  const shot = raw.shots.find((x) => (x.team_id === homeId) !== (against === 'home') && x.time >= time && x.time <= time + 1);
  if (shot) return { scored: shot.match_shot_resutl_id === 4, by: [shot.first_name, shot.last_name].filter(Boolean).join(' ') || null };
  const later = Math.max(...events.map((e) => e.time ?? 0), ...raw.shots.map((x) => x.time)) > time + 5;
  return later ? { scored: false, by: null } : null;
}

/** Ein Spiel im Format der Spielseite. Läuft im Datenlauf und während des Spiels in der App. */
export function toGame(raw, r, scale = null) {
  const names = new Map([...raw.home.players, ...raw.guest.players].map((p) => [p.id, p]));
  const people = (o, cols) => Object.entries(o).map(([id, v]) => ({ id: pid(id), name: names.get(Number(id))?.name, pos: POS[names.get(Number(id))?.position] ?? 'F', v: pack(v, cols) }));
  const team = (s) => ({ t: pack(r[s].team, TEAM), p: people(r[s].players, GAME), k: people(r[s].goalies, GOALIE) });
  const { xg, goals, penalties, parts, more } = r.course;
  const { referees: ref, trainers } = raw.header;
  const staff = {
    referees: [ref?.headReferee1, ref?.headReferee2].map((x) => x?.name).filter(Boolean),
    linesmen: [ref?.lineReferee1, ref?.lineReferee2].map((x) => x?.name).filter(Boolean),
    coaches: [trainers?.homeHeadCoach?.name ?? null, trainers?.visitorHeadCoach?.name ?? null],
  };
  return {
    form: FORM, scale, venue: raw.header.stadium || null, crowd: raw.header.numberOfViewers || null, staff, xg, parts, more,
    goals: goals.map((g) => ({ ...g, by: own(g.by), assists: g.assists.map((a) => a.name) })),
    penalties: penalties.map((p) => ({ ...p, by: own(p.by) })),
    cols: { t: TEAM, p: GAME, k: GOALIE }, home: team('home'), away: team('guest'),
  };
}

/** Torhüterzeilen während des Spiels. Die Liga zählt sie erst nach jedem Drittel. */
export function liveGoalies({ shots, events, home, clock }) {
  const all = Object.values(events).flat();
  const list = [];
  for (const side of ['home', 'visitor']) {
    const ins = all.filter((e) => e.type === 'goalkeeperChange' && e.data.team === side);
    const against = (x) => (x.team_id === home) !== (side === 'home') && x.time < 3900;
    for (const id of new Set(ins.map((e) => e.data.player?.playerId).filter(Boolean))) {
      const spans = ins.flatMap((e, i) => (e.data.player?.playerId === id ? [[e.time, ins[i + 1]?.time ?? clock]] : []));
      const within = (t) => spans.some(([from, to]) => (from < t || t === 0) && t <= to);
      list.push({
        playerId: id, teamId: side === 'home' ? home : null, wonMatches: 0, lostMatches: 0, zeros: 0,
        saves: shots.filter((x) => against(x) && x.match_shot_resutl_id === 1 && within(x.time)).length,
        goalsAgainst: all.filter((e) => e.type === 'goal' && e.data.balance !== 'GWS' && !e.data.en && e.data.team !== side && within(e.time)).length,
        timeOnIce: spans.reduce((a, [from, to]) => a + to - from, 0),
      });
    }
  }
  return list;
}
