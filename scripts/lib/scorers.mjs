import { fromOpenLiga } from '../../src/lib/openliga.ts';

/**
 * Regionalliga Nord und Nordost: TheSportsDB kennt die genauen Termine, OpenLigaDB die Torschützen und Zwischenstände,
 * trägt dort aber ab der Rückrunde für jeden Spieltag nur eine Uhrzeit ein. Beides wird je Paarung zusammengelegt.
 * Die Kennung kommt von OpenLigaDB, damit die App laufende Spiele dort selbst abfragen kann.
 */
export function addScorers(matches, raw, slugOf, now = Date.now()) {
  const at = Map.groupBy(raw, (r) => `${slugOf(r.team1)}|${slugOf(r.team2)}`);
  return matches.map((m) => {
    // Nach einem getauschten Heimrecht steht dort manchmal zweimal dieselbe Paarung, dann zählt der Spieltag.
    const list = at.get(`${m.home}|${m.away}`) ?? [];
    const r = list.find((x) => x.group?.groupOrderID === m.round) ?? (list.length === 1 ? list[0] : null);
    if (!r) return m;
    const part = ({ id, status, hs, as, decided, goals }) => ({ ...m, id, status, hs, as, decided, goals });
    // Der verlegte Termin steht manchmal nur bei einer der beiden Quellen.
    const own = fromOpenLiga(r, now);
    const off = m.status === 'postponed' && (own.status === 'final' || Date.parse(own.utc) > now);
    if (off || (own.status === 'final' && Date.parse(m.utc) > now)) return { ...part(own), utc: own.utc };
    const o = fromOpenLiga({ ...r, matchDateTimeUTC: m.utc }, now);
    if (m.status === 'final') return { ...m, id: o.id, goals: o.status === 'final' && o.hs === m.hs && o.as === m.as ? o.goals : [] };
    return o.status === 'final' || (o.status === 'live' && m.status === 'live') ? part(o) : { ...m, id: o.id };
  });
}

/** Antwortet OpenLigaDB nicht, bleiben Kennung und Torschützen vom letzten Lauf. */
export function keepScorers(matches, before) {
  const at = new Map(before.map((m) => [`${m.home}|${m.away}`, m]));
  return matches.map((m) => {
    const b = at.get(`${m.home}|${m.away}`);
    return b ? { ...m, id: b.id, goals: b.status === 'final' && b.hs === m.hs && b.as === m.as ? b.goals : m.goals } : m;
  });
}
