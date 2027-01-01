import { counts, standings, type Row } from './table.ts';
import type { League } from './types';

/* NFL und NHL: zwei Conferences mit Divisionen. Die Sieger der Divisionen und die Besten dahinter kommen in die Playoffs. */

/** Abschnitt einer Tabelle, `cut`: Linie nach diesem Platz */
export interface Section { name?: string; rows: Row[]; cut?: number }
type Divided = League & Required<Pick<League, 'conferences' | 'spots'>>;
export const isDivided = (league: League): league is Divided => !!league.conferences && !!league.spots;

export const conferenceOf = (league: Divided, slug: string) => league.conferences.find((c) => c.divisions.some((d) => d.teams.includes(slug))) ?? league.conferences[0];
export const divisionOf = (league: Divided, slug: string) => conferenceOf(league, slug).divisions.find((d) => d.teams.includes(slug));
const numbered = (rows: Row[]) => rows.map((r, i) => ({ ...r, rank: i + 1 }));

/** Ordnet Teams einer Gruppe nach den Regeln der Liga. */
function sorter(league: Divided, rows: Row[], until: number) {
  const row = new Map(rows.map((r) => [r.slug, r]));
  const pick = (slugs: string[]) => rows.filter((r) => slugs.includes(r.slug));
  // Die NHL kennt nur Werte aus der Tabelle, die stehen schon in der richtigen Reihenfolge.
  if (league.sport !== 'american') return { division: pick, others: (list: Row[]) => rows.filter((r) => list.includes(r)) };

  const games = league.matches.filter((m) => counts(m) && Date.parse(m.utc) <= until);
  const results = new Map(rows.map((r) => [r.slug, [] as [string, number][]]));
  for (const m of games) {
    const won = m.hs! > m.as! ? 1 : m.hs! < m.as! ? 0 : 0.5;
    results.get(m.home)?.push([m.away, won]);
    results.get(m.away)?.push([m.home, 1 - won]);
  }
  const share = (list: [string, number][]) => (list.length ? list.reduce((s, [, w]) => s + w, 0) / list.length : 0);
  const against = (slug: string, ok: (s: string) => boolean) => results.get(slug)!.filter(([o]) => ok(o));
  const ratio = (slug: string) => share(results.get(slug)!);
  /** Siegquote der Gegner zusammengenommen, jedes Spiel zählt */
  const strength = (list: [string, number][]) => {
    const all = list.flatMap(([o]) => results.get(o)!);
    return share(all);
  };
  const home = new Map(league.conferences.flatMap((c) => c.divisions.flatMap((d) => d.teams.map((t) => [t, { conference: c.name, division: d.name }] as const))));
  const common = (tied: string[], least: number) => {
    const shared = [...results.get(tied[0])!].map(([o]) => o).filter((o) => tied.every((t) => results.get(t)!.some(([x]) => x === o)));
    return (slug: string) => { const list = against(slug, (o) => shared.includes(o)); return tied.every((t) => against(t, (o) => shared.includes(o)).length >= least) ? share(list) : 0; };
  };
  type Step = (tied: string[]) => (slug: string) => number;
  const same = (key: 'division' | 'conference'): Step => () => (slug) => share(against(slug, (o) => home.get(o)![key] === home.get(slug)![key]));
  const victories: Step = () => (slug) => strength(results.get(slug)!.filter(([, w]) => w === 1));
  const schedule: Step = () => (slug) => strength(results.get(slug)!);
  const net: Step = () => (slug) => row.get(slug)!.diff;
  const inside: Step[] = [(tied) => (slug) => share(against(slug, (o) => tied.includes(o))), same('division'), (tied) => common(tied, 1), same('conference'), victories, schedule, net];
  // Über Divisionen hinweg zählt der direkte Vergleich bei mehr als zwei Teams nur, wenn eines alle anderen geschlagen oder gegen alle verloren hat.
  const direct: Step = (tied) => (slug) => {
    const list = against(slug, (o) => tied.includes(o));
    if (tied.length === 2) return list.length ? share(list) : 0.5;
    if (new Set(list.map(([o]) => o)).size < tied.length - 1) return 0.5;
    return list.every(([, w]) => w === 1) ? 1 : list.every(([, w]) => w === 0) ? 0 : 0.5;
  };
  const across: Step[] = [direct, same('conference'), (tied) => common(tied, 4), victories, schedule, net];

  const best = (list: string[], steps: Step[]): string => {
    let tied = list;
    for (let i = 0; tied.length > 1 && i < steps.length; i++) {
      const value = steps[i](tied);
      const top = Math.max(...tied.map(value));
      const left = tied.filter((t) => top - value(t) < 1e-9);
      // Fällt jemand heraus, beginnt der Vergleich der übrigen von vorn.
      if (left.length < tied.length && left.length > 1) i = -1;
      tied = left;
    }
    return tied[0];
  };
  const order = (list: string[], next: (tied: string[]) => string): Row[] => {
    const left = [...list], out: Row[] = [];
    while (left.length) {
      const top = Math.max(...left.map(ratio));
      const winner = next(left.filter((t) => top - ratio(t) < 1e-9));
      left.splice(left.indexOf(winner), 1);
      out.push(row.get(winner)!);
    }
    return out;
  };
  const division = (slugs: string[]) => order(slugs.filter((s) => row.has(s)), (tied) => best(tied, inside));
  const others = (list: Row[]) => order(list.map((r) => r.slug), (tied) => {
    // Je Division tritt nur das beste Team an.
    const groups = new Map<string, string[]>();
    for (const t of tied) { const d = home.get(t)!.division; groups.set(d, [...(groups.get(d) ?? []), t]); }
    return best([...groups.values()].map((g) => best(g, inside)), across);
  });
  return { division, others };
}

/** Platz in der eigenen Division, ohne Divisionen in der Liga */
export function place(league: League, slug: string, until = Infinity): Row | undefined {
  const rows = standings(league, 'all', until);
  if (!isDivided(league)) return rows.find((r) => r.slug === slug);
  return numbered(sorter(league, rows, until).division(divisionOf(league, slug)?.teams ?? [])).find((r) => r.slug === slug);
}
/** Wofür der Platz gilt: Division oder Liga */
export const placeIn = (league: League, slug: string) => (isDivided(league) ? divisionOf(league, slug)?.name : undefined) ?? league.name;

/** Rennen um die Playoffs in einer Conference. Mit einem festen Platz je Division gibt es eine gemeinsame Setzliste. */
export function race(league: Divided, name: string): Section[] {
  const { division: each, others } = sorter(league, standings(league), Infinity);
  const { divisions } = league.conferences.find((c) => c.name === name)!;
  const { division, wild } = league.spots;
  const lists = divisions.map((d) => ({ name: d.name, rows: each(d.teams) }));
  const rest = others(lists.flatMap((l) => l.rows.slice(division)));
  if (division === 1) return [{ rows: numbered([...others(lists.map((l) => l.rows[0])), ...rest]), cut: divisions.length + wild }];
  return [...lists.map((l) => ({ name: l.name, rows: numbered(l.rows.slice(0, division)) })), { name: 'Wild Card', rows: numbered(rest), cut: wild }];
}

/** Alle Divisionen, die eigene zuerst, dann der Rest der eigenen Conference */
export function divisions(league: Divided, slug: string): Section[] {
  const { division } = sorter(league, standings(league), Infinity);
  const own = conferenceOf(league, slug);
  const near = (d: { teams: string[] }) => (d.teams.includes(slug) ? 0 : own.divisions.includes(d as never) ? 1 : 2);
  return league.conferences.flatMap((c) => c.divisions).sort((a, b) => near(a) - near(b)).map((d) => ({ name: d.name, rows: numbered(division(d.teams)), cut: league.spots.division }));
}
