import { standings, type Row } from './table.ts';
import type { Cup, CupStage, League, Match, Sport, Team } from './types';

/* Turniere und Pokale: Gruppen und K.-o.-Runden aus einer Liste von Spielen. Auch für Ligadateien mit `cup`. */

/** Was eine Ansicht braucht. Passt auf Turniere ebenso wie auf Ligadateien. */
export type Play = { sport: Sport; teams: Team[]; matches: Match[]; stages?: CupStage[]; series?: League['series'] };

export interface Tie {
  key: string; a: string; b: string;
  /** Spiele des Duells, zeitlich geordnet */
  matches: Match[];
  /** Tore zusammengezählt, in Serien die Siege, aus Sicht von a */
  score: [number, number] | null;
  winner: string | null;
  /** Platz des nächsten Duells in der folgenden Runde, -1 solange offen */
  next: number;
}
export interface Round { name: string; ties: Tie[] }
export interface GroupTable { name: string; rows: Row[]; advance?: number }

const LEG = /\s*[-–,]?\s*\(?(Hin|Rück)(spiele?|runde)\)?$/i;
const KNOCKOUT = /finale?s?\b|endspiel|^\d+\. ?runde$|playoff|play-off|zwischenrunde|letzte \d+|platz \d|wild card|divisional|championship|super bowl/i;
export const roundOf = (m: Pick<Match, 'roundName'>) => (m.roundName ?? '').replace(LEG, '').replace(/^Endspiel$/, 'Finale').replace(/^(\d+)\.(?=\S)/, '$1. ').trim();
export const isGroup = (m: Pick<Match, 'roundName'>) => /^Gruppe\b/i.test(m.roundName ?? '');
export const isKnockout = (m: Pick<Match, 'roundName'>) => !isGroup(m) && KNOCKOUT.test(roundOf(m));
/** Ein Team, das noch nicht feststeht: „1. Gruppe A“ oder leer */
export const isOpen = (teams: Team[], slug: string) => (teams.find((t) => t.slug === slug) ?? { open: true }).open === true;

const key = (a: string, b: string) => [a, b].sort().join('/');

/** Mehrere Punktgleiche ordnet zuerst der direkte Vergleich, dann die Tordifferenz aus allen Gruppenspielen. */
function order(rows: Row[], matches: Match[], play: Pick<Play, 'sport' | 'teams'>): Row[] {
  const out: Row[] = [];
  for (const points of [...new Set(rows.map((r) => r.points))].sort((a, b) => b - a)) out.push(...level(rows.filter((r) => r.points === points)));
  return out;

  function level(tied: Row[]): Row[] {
    if (tied.length < 2) return tied;
    const inside = new Set(tied.map((r) => r.slug));
    const direct = new Map(table([...inside], matches.filter((m) => inside.has(m.home) && inside.has(m.away)), play).map((r) => [r.slug, r]));
    const cmp = (a: Row, b: Row) => { const [x, y] = [direct.get(a.slug)!, direct.get(b.slug)!]; return y.points - x.points || y.diff - x.diff || y.gf - x.gf; };
    const sorted = [...tied].sort(cmp);
    const sets: Row[][] = [];
    for (const r of sorted) if (sets.length && cmp(sets.at(-1)![0], r) === 0) sets.at(-1)!.push(r); else sets.push([r]);
    if (sets.length === 1) return sorted.sort((a, b) => b.diff - a.diff || b.gf - a.gf);
    return sets.flatMap(level);
  }
}
function table(slugs: string[], matches: Match[], { sport, teams }: Pick<Play, 'sport' | 'teams'>): Row[] {
  const list = slugs.map((s) => teams.find((t) => t.slug === s) ?? { slug: s, name: s, short: s, colors: [] });
  return standings({ key: '', name: '', provider: 'openligadb', season: 0, updatedAt: '', zones: [], adjustments: {}, sport, teams: list, matches: matches.map((m) => ({ ...m, roundName: 'Spieltag' })) });
}

/** Tabelle einer Gruppe. Ohne gespieltes Spiel bleibt die Reihenfolge der Auslosung. */
export function groupTable(slugs: string[], matches: Match[], play: Pick<Play, 'sport' | 'teams'>): Row[] {
  const rows = table(slugs, matches, play);
  const sorted = rows.some((r) => r.played) ? order(rows, matches, play) : slugs.map((s) => rows.find((r) => r.slug === s)!);
  return sorted.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** Abschnitte des Turniers. Ohne Angabe ergeben sie sich aus den Namen der Runden. */
export function stagesOf(play: Play): CupStage[] {
  if (play.stages?.length) return play.stages;
  const names = [...new Set(play.matches.filter(isGroup).map((m) => m.roundName!))].sort((a, b) => a.localeCompare(b, 'de'));
  return [
    ...(names.length ? [{ name: 'Gruppen', groups: names.map((name) => ({ name, teams: [...new Set(play.matches.filter((m) => m.roundName === name).flatMap((m) => [m.home, m.away]))] })) }] : []),
    ...(play.matches.some(isKnockout) ? [{ name: 'K.-o.', knockout: true }] : []),
  ];
}

/** Hat der Wettbewerb Gruppen oder einen Turnierbaum? Ligen zeigen ihn, sobald die Playoffs feststehen. */
export const hasTree = (l: League) => (l.cup ? stagesOf(l).length > 0 : (!!l.series || !!l.conferences) && l.matches.some(isKnockout));

export function groupsOf(play: Play, stage: CupStage): GroupTable[] {
  return (stage.groups ?? []).map((g) => {
    const inside = new Set(g.teams);
    // In der Hauptrunde zählen die Spiele gegen Mitgereiste aus der Vorrunde weiter.
    const list = play.matches.filter((m) => inside.has(m.home) && inside.has(m.away) && (m.roundName === g.name || (stage.carry && isGroup(m))));
    return { name: g.name, rows: groupTable(g.teams, list, play), advance: stage.advance };
  });
}

function tie(a: string, b: string, list: Match[], twoLegs: boolean, series?: number): Tie {
  const matches = [...list].sort((x, y) => x.utc.localeCompare(y.utc));
  const played = matches.filter((m) => m.hs != null && m.as != null);
  const score: [number, number] | null = played.length ? [0, 0] : null;
  if (series) {
    for (const m of played) score![(m.hs! > m.as!) === (m.home === a) ? 0 : 1]++;
    return { key: matches[0]?.id ?? `${a}/${b}`, a, b, matches, score, winner: score?.[0] === series ? a : score?.[1] === series ? b : null, next: -1 };
  }
  for (const m of played) { score![0] += m.home === a ? m.hs! : m.as!; score![1] += m.home === a ? m.as! : m.hs!; }
  const done = matches.length >= (twoLegs ? 2 : 1) && matches.every((m) => m.status === 'final');
  return { key: matches[0]?.id ?? `${a}/${b}`, a, b, matches, score, winner: done && score && score[0] !== score[1] ? (score[0] > score[1] ? a : b) : null, next: -1 };
}

/** K.-o.-Runden in der Reihenfolge des Turnierbaums, dazu Spiele um Platz 3 und Ähnliches. */
export function knockout(play: Play, stage?: CupStage): { rounds: Round[]; extra: Match[] } {
  const extra: Match[] = [];
  const by = new Map<string, Match[]>();
  for (const m of play.matches.filter(isKnockout)) {
    if (/platz \d/i.test(m.roundName!)) extra.push(m);
    else by.set(roundOf(m), [...(by.get(roundOf(m)) ?? []), m]);
  }
  const first = (list: Match[]) => list.reduce((t, m) => (m.utc < t ? m.utc : t), list[0].utc);
  const names = stage?.plan?.map((r) => r.name) ?? [];
  const rest = [...by].filter(([n]) => !names.includes(n)).sort((x, y) => first(x[1]).localeCompare(first(y[1]))).map(([n]) => n);
  const open = (s: string) => isOpen(play.teams, s);

  const rounds: Round[] = [...rest, ...names].map((name) => {
    const list = by.get(name) ?? [];
    const pairs = new Map<string, Match[]>();
    for (const m of list) { const k = open(m.home) || open(m.away) ? m.id : key(m.home, m.away); pairs.set(k, [...(pairs.get(k) ?? []), m]); }
    const two = list.some((m) => LEG.test(m.roundName!)) || [...pairs.values()].some((p) => p.length > 1);
    const ties = [...pairs.values()].map((p) => { const m = [...p].sort((x, y) => x.utc.localeCompare(y.utc))[0]; return tie(m.home, m.away, p, two, typeof play.series === 'object' ? play.series[name] : play.series); });
    const slots = stage?.plan?.find((r) => r.name === name)?.slots;
    if (!slots) return { name, ties };
    const placed = slots.map(([a, b]) => {
      const at = ties.findIndex((t) => [t.a, t.b].some((s) => !open(s) && (s === a || s === b)));
      return at < 0 ? null : ties.splice(at, 1)[0];
    });
    const known = ties.filter((t) => !open(t.a) || !open(t.b));
    return { name, ties: slots.map(([a, b], i) => placed[i] ?? (open(a) && open(b) ? known.shift() : undefined) ?? { ...tie(a, b, [], two), key: `${name}${i}` }) };
  });

  // Fehlt der Ausgang eines Elfmeterschießens oder ein Spiel einer Serie, verrät die nächste Runde den Sieger.
  for (const [r, { ties }] of rounds.entries()) for (const t of ties)
    if (!t.winner && t.score && t.matches.every((m) => m.status === 'final')) {
      const on = [t.a, t.b].filter((s) => rounds[r + 1]?.ties.some((n) => n.a === s || n.b === s));
      if (on.length === 1) t.winner = on[0];
    }

  // Wer in der Runde davor verloren hat, spielt um Platz 3.
  for (let r = rounds.length - 1; r > 0; r--) {
    const lost = new Set(rounds[r - 1].ties.flatMap((t) => (t.winner ? [t.winner === t.a ? t.b : t.a] : [])));
    rounds[r].ties = rounds[r].ties.filter((t) => { const out = lost.has(t.a) && lost.has(t.b); if (out) extra.push(...t.matches); return !out; });
  }
  const filled = rounds.filter((r) => r.ties.length);
  const fixed = !!stage?.fixed;
  for (let r = filled.length - 1; r >= 0; r--) {
    const after = filled[r + 1]?.ties;
    const { ties } = filled[r];
    ties.forEach((t, i) => {
      const at = after?.findIndex((n) => (t.winner ? [t.winner] : [t.a, t.b]).some((s) => !open(s) && (n.a === s || n.b === s))) ?? -1;
      t.next = at >= 0 || !after ? at : fixed && ties.length === 2 * after.length ? i >> 1 : -1;
    });
    if (!fixed) {
      const place = (t: Tie) => (t.next < 0 ? Infinity : t.next * 2 + ([t.a, t.b].includes(after![t.next].b) ? 1 : 0));
      const when = (t: Tie) => t.matches[0]?.utc ?? '';
      ties.sort((x, y) => (place(x) === place(y) ? when(x).localeCompare(when(y)) : place(x) - place(y)));
    }
  }
  return { rounds: filled, extra: extra.sort((a, b) => a.utc.localeCompare(b.utc)) };
}

/** Abschnitt, der gerade läuft oder als Nächstes kommt */
export function currentStage(play: Play): number {
  const stages = stagesOf(play);
  const of = (m: Match) => stages.findIndex((s) => (s.knockout ? isKnockout(m) : s.groups?.some((g) => g.name === m.roundName)));
  const next = play.matches.filter((m) => m.status !== 'final').map(of).filter((i) => i >= 0);
  return next.length ? Math.min(...next) : Math.max(0, play.matches.length ? stages.length - 1 : 0);
}

const ended = (m: Match, now: number) => m.status === 'final' || m.status === 'postponed' || Date.parse(m.utc) < now - 5 * 36e5;
export const coming = (cup: Cup, now = Date.now()) => cup.matches.filter((m) => !ended(m, now));
export const results = (cup: Cup) => cup.matches.filter((m) => m.status === 'final');

/** Eigenes Team, solange es noch ein Spiel vor sich hat: die Vorgabe des Turniers oder ein verfolgter Verein. */
export function ownTeam(cup: Cup, followed: string[], now = Date.now()): string | undefined {
  const next = coming(cup, now);
  return [...followed, ...(cup.own ? [cup.own] : [])].find((s) => next.some((m) => m.home === s || m.away === s));
}
