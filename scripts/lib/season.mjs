/* Saisonwechsel: Ab Juli sucht der Datenlauf die neue Saison, die alte bleibt stehen, bis der neue Spielplan steht. */
const HOUR = 36e5, DAY = 24 * HOUR;

/** „uel{season}“ heißt bei OpenLigaDB mal „uel2026“, mal nur „uel“. */
export const idsOf = (id, year) => (id.includes('{season}') ? [id.replace('{season}', year), id.replace('{season}', '')] : [id]);

/** Reicht der neue Spielplan für den Wechsel? Ein paar vorab eingetragene Spiele reichen nicht, ein naher Saisonstart schon. */
export const enough = (matches, previous, now) => matches.length > 0
  && (matches.length >= previous.matches.length / 2 || matches.some((m) => Date.parse(m.utc) < now + 7 * DAY));

/**
 * Was der Lauf von der neuen Saison lädt: zweimal am Tag nachsehen, ob es den ersten Spieltag gibt,
 * danach je Lauf einige Spieltage. Ein vollständiger, aber noch zu kleiner Spielplan wird täglich neu geladen.
 */
export function nextStep(stage, rounds, now, size = 4) {
  const wait = now - (Date.parse(stage.askedAt) || 0);
  if (!stage.matches.length) return { rounds: wait > 12 * HOUR ? rounds.slice(0, 1) : [] };
  const open = rounds.filter((r) => !stage.roundsAt[r]);
  if (open.length) return { rounds: open.slice(0, size) };
  return wait > DAY ? { restart: true, rounds: rounds.slice(0, size) } : { rounds: [] };
}
