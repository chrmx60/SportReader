import type { Stint } from './bio';

/* Wird vom Datenlauf und von der App benutzt. */

export const SHELVES = 20;
/** Steckbriefe liegen auf mehrere Dateien verteilt, damit ein Spielerprofil nicht alle laden muss. */
export const shelf = (id: string) => [...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % SHELVES;

/** Spieler, Verein, von, bis */
export type MateRow = [string, string, number, number];

/** Wer mit wem zur gleichen Zeit im selben Verein war, ohne die heutigen Mitspieler, höchstens 40. */
export function findMates(players: { id: string; team: string }[], career: (id: string) => Stint[] | undefined, now = new Date().getFullYear()): Record<string, MateRow[]> {
  const byClub = new Map<string, { p: { id: string; team: string }; x: Stint }[]>();
  for (const p of players) for (const x of career(p.id) ?? []) {
    if (!x.f) continue;
    const k = x.c.toLowerCase();
    if (!byClub.has(k)) byClub.set(k, []);
    byClub.get(k)!.push({ p, x });
  }
  const out: Record<string, MateRow[]> = {};
  for (const me of players) {
    const best = new Map<string, MateRow>();
    for (const y of career(me.id) ?? []) for (const { p, x } of (y.f && byClub.get(y.c.toLowerCase())) || []) {
      if (p.id === me.id || p.team === me.team) continue;
      const from = Math.max(x.f!, y.f!);
      const to = Math.min(x.t ?? now, y.t ?? now);
      const old = best.get(p.id);
      // Nur ein gemeinsames Jahr heißt oft: einer ging, als der andere kam.
      if (to > from && (!old || to - from > old[3] - old[2])) best.set(p.id, [p.id, x.c, from, to]);
    }
    if (best.size) out[me.id] = [...best.values()].sort((a, b) => b[3] - a[3] || b[3] - b[2] - (a[3] - a[2])).slice(0, 40);
  }
  return out;
}
