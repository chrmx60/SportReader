const FINAL = new Set(['FT', 'AET', 'AOT', 'PEN', 'AP', 'Match Finished']);
const OFF = new Set(['PST', 'CANC', 'ABD', 'SUSP', 'Postponed']);

/** Runden nach der Hauptrunde tragen bei dieser Quelle feste Nummern. */
export const KNOCKOUT = { 160: 'Wild Card', 170: 'Play-in', 180: 'Play-in', 125: 'Viertelfinale', 150: 'Halbfinale', 200: 'Finale' };

/**
 * Abschnitte aus dem Ergebnistext: im Basketball eine Zeile je Team („Quarters:<br>20 21 28 25“),
 * im Handball eine Zeile je Halbzeit, im Football eine je Viertel und für die Verlängerung. Gilt nur, wenn die Summe den Endstand ergibt.
 */
export function periodsOf(text, hs, as) {
  const lines = (text ?? '').split(/<br>/i).map((l) => l.trim()).filter((l) => /^\d+( \d+)+$/.test(l)).map((l) => l.split(' ').map(Number));
  const list = lines.length === 2 && /quarter/i.test(text) ? lines[0].map((h, i) => [h, lines[1][i]])
    : (lines.length === 2 && /half/i.test(text)) || (lines.length > 3 && lines.every((l) => l.length === 2)) ? lines : [];
  const sum = (k) => list.reduce((s, p) => s + p[k], 0);
  return list.length > 1 && sum(0) === hs && sum(1) === as ? list : undefined;
}

export function fromSportsDb(e, now = Date.now()) {
  const stamp = (e.strTimestamp || `${e.dateEvent}T${e.strTime || '00:00:00'}`).replace(/(\+00:00|Z)$/, '');
  const utc = `${stamp}Z`;
  const has = e.intHomeScore != null && e.intHomeScore !== '';
  const age = now - Date.parse(utc);
  let status = 'scheduled';
  if (OFF.has(e.strStatus) || e.strPostponed === 'yes') status = 'postponed';
  else if (FINAL.has(e.strStatus) && has) status = 'final';
  else if (age >= 0 && age < 3 * 3600e3) status = 'live';
  else if (age >= 0) status = has ? 'final' : 'postponed';
  // Diese Quelle liefert keinen verlässlichen Zwischenstand, deshalb nur Endergebnisse.
  const done = status === 'final';
  return {
    id: `s${e.idEvent}`,
    round: Number(e.intRound) || null,
    roundName: KNOCKOUT[e.intRound] ?? `${e.intRound}. Spieltag`,
    utc,
    home: { name: e.strHomeTeam, id: e.idHomeTeam, icon: e.strHomeTeamBadge },
    away: { name: e.strAwayTeam, id: e.idAwayTeam, icon: e.strAwayTeamBadge },
    status,
    hs: done ? Number(e.intHomeScore) : null,
    as: done ? Number(e.intAwayScore) : null,
    decided: done ? ({ AET: 'OT', AOT: 'OT', PEN: 'SO', AP: 'SO' }[e.strStatus] ?? null) : null,
    group: e.strGroup || undefined,
    goals: [],
    periods: done ? periodsOf(e.strResult, Number(e.intHomeScore), Number(e.intAwayScore)) : undefined,
    venue: e.strVenue || null,
  };
}

/** Alle Runden einer Liga: die Spieltage und, falls vorhanden, die Runden danach. */
export const roundsOf = (cfg) => [...Array.from({ length: cfg.rounds }, (_, i) => i + 1), ...(cfg.finals ?? [])];

/** Runden, die in einer Liga anders heißen: `cfg.named` für die nach der Hauptrunde, `cfg.regular` statt „Spieltag“, leer heißt ohne Namen. */
export const nameRounds = (cfg, matches) => matches.map((m) => {
  if (KNOCKOUT[m.round] || cfg.regular == null) return { ...m, roundName: cfg.named?.[m.round] ?? m.roundName };
  return { ...m, roundName: cfg.regular ? `${cfg.regular} ${m.round}` : null };
});

/**
 * Wettbewerb mit Gruppen: Statt „3. Spieltag“ zählt die Gruppe. Abschnitte aus `cfg.groups`, je { name, to, advance, carry },
 * `to` ist der letzte Spieltag des Abschnitts.
 */
export const inGroups = (cfg, matches) => matches.map(({ group, ...m }) => (!cfg.groups || !/spieltag/i.test(m.roundName) ? m
  : { ...m, roundName: group ? `Gruppe ${group}` : cfg.groups.find((g) => m.round <= g.to)?.name ?? m.roundName }));
export function groupStages(cfg, matches) {
  if (!cfg.groups) return undefined;
  let from = 0;
  const stages = cfg.groups.flatMap(({ to, ...stage }) => {
    const games = matches.filter((m) => m.round > from && m.round <= to && /^Gruppe/.test(m.roundName));
    from = to;
    const names = [...new Set(games.map((m) => m.roundName))].sort();
    return names.length ? [{ ...stage, groups: names.map((name) => ({ name, teams: [...new Set(games.filter((m) => m.roundName === name).flatMap((m) => [m.home, m.away]))] })) }] : [];
  });
  return matches.some((m) => KNOCKOUT[m.round]) ? [...stages, { name: 'K.-o.', knockout: true }] : stages;
}

const DAY = 864e5;
const seen = (previous, r) => Date.parse(previous.roundsAt?.[r] ?? 0) || 0;
const due = (previous, r, now) => previous.matches.some((m) => {
  const t = Date.parse(m.utc);
  return m.round === r && m.status !== 'final' && m.status !== 'postponed' && t < now && t > now - 4 * DAY;
});

/**
 * Welche Spieltage dieser Lauf lädt: zuerst die mit gerade fälligen Ergebnissen, dann die am längsten
 * nicht geprüften (älter als ein Tag). Wenige pro Lauf, denn die freie Quelle drosselt schnell.
 */
export function roundsToFetch(previous, total, now = Date.now(), max = 8) {
  const all = Array.isArray(total) ? total : Array.from({ length: total }, (_, i) => i + 1);
  if (!previous?.matches?.length) return all;
  const stale = all.filter((r) => !due(previous, r, now) && now - seen(previous, r) > DAY).sort((a, b) => seen(previous, a) - seen(previous, b));
  return [...all.filter((r) => due(previous, r, now)), ...stale].slice(0, max);
}

/**
 * Verteilt die Abrufe eines Laufs auf alle Ligen dieser Quelle: erst reihum die fälligen Ergebnisse,
 * der Rest geht an die Spieltage, die am längsten nicht geprüft wurden, egal aus welcher Liga.
 */
export function shareRounds(leagues, now = Date.now(), budget = 16) {
  const out = new Map(leagues.map((l) => [l.key, []]));
  const first = [], rest = [];
  for (const { key, previous, total } of leagues) {
    if (!previous?.matches?.length) continue;
    roundsToFetch(previous, total, now, Infinity).forEach((r, i) => (due(previous, r, now)
      ? first.push({ key, r, turn: i, at: seen(previous, r) }) : rest.push({ key, r, turn: 0, at: seen(previous, r) })));
  }
  const order = (a, b) => a.turn - b.turn || a.at - b.at;
  for (const { key, r } of [...first.sort(order), ...rest.sort(order)].slice(0, budget)) out.get(key).push(r);
  return out;
}

/**
 * OpenLigaDB wird von Freiwilligen gepflegt. Manchmal bricht die Erfassung mitten im Spiel ab,
 * dann fehlen Tore im Endstand. Nennt die zweite Quelle mehr Tore, gilt deren Ergebnis.
 */
export function corrections(matches, second) {
  const at = new Map(second.filter((m) => m.status === 'final').map((m) => [`${m.home}|${m.away}|${m.utc.slice(0, 10)}`, m]));
  const out = {};
  for (const m of matches) {
    const o = m.status === 'final' && at.get(`${m.home}|${m.away}|${m.utc.slice(0, 10)}`);
    if (o && o.hs + o.as > m.hs + m.as) out[m.id] = { hs: o.hs, as: o.as, decided: o.decided };
  }
  return out;
}
export const correct = (matches, fixes) =>
  matches.map((m) => (fixes[m.id] && m.status === 'final' && fixes[m.id].hs + fixes[m.id].as > m.hs + m.as ? { ...m, ...fixes[m.id] } : m));
