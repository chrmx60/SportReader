const FINAL = new Set(['FT', 'AET', 'AOT', 'PEN', 'AP', 'Match Finished']);
const OFF = new Set(['PST', 'CANC', 'ABD', 'SUSP', 'Postponed']);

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
    roundName: `${e.intRound}. Spieltag`,
    utc,
    home: { name: e.strHomeTeam },
    away: { name: e.strAwayTeam },
    status,
    hs: done ? Number(e.intHomeScore) : null,
    as: done ? Number(e.intAwayScore) : null,
    decided: done ? ({ AET: 'OT', AOT: 'OT', PEN: 'SO', AP: 'SO' }[e.strStatus] ?? null) : null,
    goals: [],
    venue: e.strVenue || null,
  };
}

/**
 * Welche Spieltage dieser Lauf lädt: zuerst die mit gerade fälligen Ergebnissen, dann die am längsten
 * nicht geprüften (älter als ein Tag). Wenige pro Lauf, denn die freie Quelle drosselt schnell.
 */
export function roundsToFetch(previous, total, now = Date.now(), max = 8) {
  const all = Array.from({ length: total }, (_, i) => i + 1);
  if (!previous?.matches?.length) return all;
  const seen = (r) => Date.parse(previous.roundsAt?.[r] ?? 0) || 0;
  const due = (r) => previous.matches.some((m) => {
    const t = Date.parse(m.utc);
    return m.round === r && m.status !== 'final' && m.status !== 'postponed' && t < now && t > now - 4 * 864e5;
  });
  const stale = all.filter((r) => !due(r) && now - seen(r) > 864e5).sort((a, b) => seen(a) - seen(b));
  return [...all.filter(due), ...stale].slice(0, max);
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
