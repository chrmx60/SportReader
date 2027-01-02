/**
 * Prognose im DFB-Pokal. Die Stärke eines Vereins ist seine Spielklasse und seine Stärke in der eigenen Liga (forecast.mjs).
 * EDGE ist an 254 Pokalspielen zwischen Vereinen der ersten drei Ligen eingestellt (2013 bis 2025, je Saison ausgelassen geprüft:
 * Fehler 0,208, nur nach Spielklasse und Heimrecht 0,229, Münzwurf 0,250).
 */
import { counts } from '../../src/lib/table.ts';
import { MODEL, random, strengths } from './forecast.mjs';

const EDGE = { home: 0.2, tier: 0.97, strength: 3.64 };
const ROUNDS = { Achtelfinale: 8, Viertelfinale: 4, Halbfinale: 2, Finale: 1 };
const FEW = 45; // Spiele je Liga, vorher sagen die Ergebnisse zu wenig

/** leagues: die Ligadateien von oben nach unten. Ergebnis wie die Wertungen in seriescast.mjs, `name` ist das Kürzel des Vereins. */
export function pokalForecast(cup, leagues, { runs = 10000 } = {}) {
  const power = new Map();
  leagues.forEach((l, tier) => {
    const done = l?.matches.filter(counts) ?? [];
    if (done.length < FEW) return;
    const fit = strengths(l, done, MODEL[l.sport]);
    l.teams.forEach((t, i) => power.set(t.slug, EDGE.strength * fit.attack[i] - EDGE.tier * tier));
  });
  const names = Object.keys(ROUNDS);
  const games = names.map((r) => cup.matches.filter((m) => m.roundName === r && power.has(m.home) && power.has(m.away)));
  // Die letzte Runde, deren Paarungen alle feststehen
  const from = names.findLastIndex((r, k) => games[k].length === ROUNDS[r]);
  if (from < 0 || games[3].some((m) => m.status === 'final')) return undefined;
  const winner = (m) => (m.status !== 'final' || m.hs === m.as ? null : m.hs > m.as ? m.home : m.away);
  const wins = (h, a, neutral) => 1 / (1 + Math.exp(power.get(a) - power.get(h) - (neutral ? 0 : EDGE.home)));
  const rand = random(cup.season);
  const reached = new Map();
  const note = (t, k) => { if (!reached.has(t)) reached.set(t, [0, 0, 0, 0]); reached.get(t)[k]++; };
  for (let run = 0; run < runs; run++) {
    let pairs = games[from].map((m) => [m.home, m.away, winner(m)]);
    for (let k = from; k < 4; k++) {
      const through = pairs.map(([h, a, w]) => w ?? (rand() < wins(h, a, k === 3) ? h : a));
      through.forEach((t) => note(t, k));
      // Jede Runde wird neu ausgelost, auch das Heimrecht.
      for (let i = through.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [through[i], through[j]] = [through[j], through[i]]; }
      pairs = Array.from({ length: through.length / 2 }, (_, i) => [through[2 * i], through[2 * i + 1], null]);
    }
  }
  const goals = ['Viertelf.', 'Halbf.', 'Finale', 'Titel'];
  const open = Math.max(from, 1); // höchstens drei Spalten
  const rows = [...reached].map(([name, r]) => ({ name, points: 0, chances: r.slice(open).map((x) => Math.round((x / runs) * 1e4) / 1e4) }));
  return [{ name: 'Turnier', goals: goals.slice(open), left: 0, rows: rows.sort((a, b) => b.chances.at(-1) - a.chances.at(-1)) }];
}
