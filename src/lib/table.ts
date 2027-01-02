import type { League, Match, Side } from './types';

export interface Row {
  slug: string; rank: number; played: number;
  won: number; wonOT: number; /** davon nach Penaltyschießen */ wonSO: number; drawn: number; lostOT: number; lost: number;
  gf: number; ga: number; diff: number; points: number; adjustment: number;
}
export type Scope = 'all' | Side;
export type Outcome = 'S' | 'U' | 'N';

/** Hauptrunde: „3. Spieltag“, in der NFL „Woche 3“, in der NHL ohne Namen */
export const isRegular = (m: Pick<Match, 'roundName'>) => /spieltag|^woche/i.test(m.roundName ?? 'Spieltag');
/** Playoffs zählen nicht zur Tabelle. */
export const counts = (m: Match) => m.status === 'final' && isRegular(m);

/** Wer gerade spielt, mit dem laufenden Spiel */
export const playing = (matches: Match[]) => new Map(matches.filter((m) => m.status === 'live').flatMap((m) => [[m.home, m], [m.away, m]] as const));
const scoreCounts = (m: Match, sport: League['sport']) => m.status === 'live' && m.hs != null && m.as != null && !(sport === 'basketball' && m.hs === m.as);
/** Läuft ein Spiel der Hauptrunde, dessen Stand bekannt ist? */
export const hasLive = (league: League) => league.matches.some((m) => isRegular(m) && scoreCounts(m, league.sport));
/** Für die Livetabelle: alles so, als wäre jetzt Schluss. Im Basketball zählt ein Gleichstand noch nicht, im Eishockey bringt ein Tor nach der 60. Minute nur zwei Punkte. */
export const ifOver = <T extends Pick<League, 'sport' | 'matches'>>(play: T): T => ({ ...play, matches: play.matches.map((m) => (!scoreCounts(m, play.sport) ? m
  : { ...m, status: 'final' as const, decided: m.decided ?? (play.sport === 'hockey' && m.hs !== m.as && (m.goals.at(-1)?.minute ?? 0) > 60 ? 'OT' as const : null) })) });

/**
 * Fußball 3/1/0. Handball und Football 2/1/0. Basketball 2/0, auch nach Verlängerung. Eishockey 3/2/1/0: Sieg nach Verlängerung
 * zwei Punkte, Niederlage einen. In der NHL bringt auch der Sieg in regulärer Spielzeit nur zwei Punkte.
 */
export function pointsFor(m: Match, side: Side, { sport, conferences }: Pick<League, 'sport' | 'conferences'>): number {
  const own = side === 'home' ? m.hs! : m.as!;
  const other = side === 'home' ? m.as! : m.hs!;
  if (own === other) return 1;
  const extra = sport === 'hockey' && m.decided;
  return own > other ? (extra || ['handball', 'basketball', 'american'].includes(sport) || conferences ? 2 : 3) : extra ? 1 : 0;
}

/**
 * Österreich: Nach 22 Runden teilt sich die Liga. Ab dann bleibt die obere Gruppe vor der unteren,
 * egal wie viele Punkte dazukommen. Punkte werden seit 2026/27 nicht mehr halbiert.
 */
function upperGroup(league: League, until: number): Set<string> | null {
  if (!league.split) return null;
  const { after, size } = league.split;
  const first = league.matches.filter((m) => (m.round ?? 0) <= after);
  if (!first.length || first.some((m) => m.status !== 'final' || Date.parse(m.utc) > until)) return null;
  const table = standings({ ...league, split: undefined, matches: first }, 'all', until);
  return new Set(table.slice(0, size).map((r) => r.slug));
}

/** Tore oder Körbe, die in der Tabelle zählen */
const scored = (m: Match, { regulation }: League): [number, number] => (regulation && (m.periods?.length ?? 0) > 4
  ? m.periods!.slice(0, 4).reduce<[number, number]>((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]) : [m.hs!, m.as!]);

/**
 * Direkter Vergleich (Spanien, Italien): Punkte und Tordifferenz aus den Spielen der Punktgleichen untereinander.
 * Er gilt erst, wenn alle diese Spiele gespielt sind, bis dahin entscheidet die Tordifferenz.
 */
function duels(league: League, rows: Row[], until: number): Map<string, number> {
  const out = new Map(rows.map((r) => [r.slug, 0]));
  for (const points of new Set(rows.map((r) => r.points))) {
    const tied = new Set(rows.filter((r) => r.points === points).map((r) => r.slug));
    if (tied.size < 2) continue;
    const games = league.matches.filter((m) => tied.has(m.home) && tied.has(m.away) && counts(m) && Date.parse(m.utc) <= until);
    if (games.length < tied.size * (tied.size - 1)) continue;
    for (const m of games) for (const side of ['home', 'away'] as Side[]) {
      const [h, a] = scored(m, league);
      const diff = side === 'home' ? h - a : a - h;
      out.set(m[side], out.get(m[side])! + pointsFor(m, side, league) * 1000 + diff);
    }
  }
  return out;
}

export function standings(league: League, scope: Scope = 'all', until = Infinity): Row[] {
  const rows = new Map<string, Row>();
  for (const t of league.teams) {
    const adjustment = scope === 'all' ? (league.adjustments[t.slug] ?? 0) : 0;
    rows.set(t.slug, { slug: t.slug, rank: 0, played: 0, won: 0, wonOT: 0, wonSO: 0, drawn: 0, lostOT: 0, lost: 0, gf: 0, ga: 0, diff: 0, points: adjustment, adjustment });
  }
  for (const m of league.matches) {
    if (!counts(m) || Date.parse(m.utc) > until) continue;
    for (const side of ['home', 'away'] as Side[]) {
      if (scope !== 'all' && scope !== side) continue;
      const r = rows.get(m[side]);
      if (!r) continue;
      const own = side === 'home' ? m.hs! : m.as!;
      const other = side === 'home' ? m.as! : m.hs!;
      const extra = league.sport === 'hockey' && !!m.decided;
      r.played++;
      const [h, a] = scored(m, league);
      r.gf += side === 'home' ? h : a;
      r.ga += side === 'home' ? a : h;
      r.points += pointsFor(m, side, league);
      if (own > other && m.decided === 'SO') r.wonSO++;
      if (own === other) r.drawn++;
      else if (own > other) extra ? r.wonOT++ : r.won++;
      else extra ? r.lostOT++ : r.lost++;
    }
  }
  const list = [...rows.values()];
  const upper = scope === 'all' ? upperGroup(league, until) : null;
  const group = (r: Row) => (upper && !upper.has(r.slug) ? 1 : 0);
  for (const r of list) r.diff = r.gf - r.ga;
  const name = new Map(league.teams.map((t) => [t.slug, t.name]));
  // Ligaphase der Europapokale: nach Toren zählen Auswärtstore, Siege und Auswärtssiege.
  const away = league.cup && !league.wins && scope === 'all' ? new Map(standings(league, 'away', until).map((r) => [r.slug, r])) : null;
  const uefa = (a: Row, b: Row) => (away ? away.get(b.slug)!.gf - away.get(a.slug)!.gf || b.won - a.won || away.get(b.slug)!.won - away.get(a.slug)!.won : 0);
  const duel = league.duel && scope === 'all' ? duels(league, list, until) : null;
  const wins = (a: Row, b: Row) => (league.wins ? b.won - a.won || b.wonOT - a.wonOT : 0);
  // NFL: Siegquote, ein Unentschieden zählt halb. NHL: weniger Spiele, dann Siege ohne Verlängerung und ohne Penaltyschießen.
  const ratio = (r: Row) => (r.played ? r.points / r.played : 0);
  const order = !league.conferences ? null : league.sport === 'american' ? (a: Row, b: Row) => ratio(b) - ratio(a) || b.diff - a.diff
    : (a: Row, b: Row) => b.points - a.points || a.played - b.played || b.won - a.won || b.won + b.wonOT - b.wonSO - (a.won + a.wonOT - a.wonSO) || b.won + b.wonOT - a.won - a.wonOT;
  list.sort((a, b) => order?.(a, b) || group(a) - group(b) || b.points - a.points || wins(a, b) || (duel ? duel.get(b.slug)! - duel.get(a.slug)! : 0) || b.diff - a.diff || b.gf - a.gf || uefa(a, b) || name.get(a.slug)!.localeCompare(name.get(b.slug)!, 'de'));
  list.forEach((r, i) => (r.rank = i + 1));
  return list;
}

export const matchesOf = (league: League, slug: string) => league.matches.filter((m) => m.home === slug || m.away === slug);
/** Spiele aus allen Wettbewerben eines Vereins, nach Beginn sortiert */
export interface Fixture { match: Match; league: League }
export const fixtures = (leagues: League[], slug: string): Fixture[] =>
  leagues.flatMap((league) => matchesOf(league, slug).map((match) => ({ match, league }))).sort((a, b) => a.match.utc.localeCompare(b.match.utc));
export const sideOf = (m: Match, slug: string): Side => (m.home === slug ? 'home' : 'away');

export function outcome(m: Match, slug: string): Outcome {
  const own = m.home === slug ? m.hs! : m.as!;
  const other = m.home === slug ? m.as! : m.hs!;
  return own > other ? 'S' : own < other ? 'N' : 'U';
}

/** Platz nach jedem eigenen Spiel. */
export function rankHistory(league: League, slug: string, place = (until: number) => standings(league, 'all', until).find((r) => r.slug === slug)) {
  return matchesOf(league, slug)
    .filter(counts)
    .map((m) => {
      // Ende des Spieltags abwarten, damit alle Partien dieses Tages zählen.
      const end = Date.parse(m.utc.slice(0, 10) + 'T23:59:59Z');
      const row = place(end)!;
      return { match: m, rank: row.rank, points: row.points, played: row.played };
    });
}

export function streak(league: League, slug: string): { kind: Outcome | 'ungeschlagen' | 'sieglos'; count: number } | null {
  const o = matchesOf(league, slug).filter(counts).map((m) => outcome(m, slug)).reverse();
  if (!o.length) return null;
  const run = (ok: (x: Outcome) => boolean) => { const i = o.findIndex((x) => !ok(x)); return i < 0 ? o.length : i; };
  const same = run((x) => x === o[0]);
  const unbeaten = run((x) => x !== 'N');
  const winless = run((x) => x !== 'S');
  if (unbeaten > same) return { kind: 'ungeschlagen', count: unbeaten };
  if (winless > same) return { kind: 'sieglos', count: winless };
  return { kind: o[0], count: same };
}

export function scorers(league: League, slug: string) {
  const tally = new Map<string, number>();
  for (const m of matchesOf(league, slug))
    for (const g of m.goals) if (g.name && !g.note?.includes('Eigentor') && g.side === sideOf(m, slug)) tally.set(g.name, (tally.get(g.name) ?? 0) + 1);
  return [...tally].map(([name, goals]) => ({ name, goals })).sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name, 'de'));
}
