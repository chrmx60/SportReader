import type { Goal, Match, Status } from './types';

/* Wird vom Datenlauf und von der App benutzt (Live-Abfrage im Browser). */

type Raw = any;
const isShootout = (r: Raw) => /penal|shoot|n\.? ?p|elfm/i.test(r.resultName);
const isOvertime = (r: Raw) => /overtime|verl|nachspiel|n\.? ?v/i.test(r.resultName);

interface RawTeam { name: string; short?: string; id?: string; icon?: string }
export type RawMatch = Omit<Match, 'home' | 'away'> & { home: RawTeam; away: RawTeam };

export function fromOpenLiga(m: Raw, now = Date.now()): RawMatch {
  const results: Raw[] = m.matchResults ?? [];
  const goals: Raw[] = (m.goals ?? [])
    .slice()
    .sort((a: Raw, b: Raw) => a.scoreTeam1 + a.scoreTeam2 - (b.scoreTeam1 + b.scoreTeam2));
  const so = results.find(isShootout);
  const ot = results.find(isOvertime);
  const final = so ?? ot ?? results.find((r) => r.resultTypeID === 2);
  const utc: string = m.matchDateTimeUTC;
  const age = now - Date.parse(utc);

  let status: Status = 'scheduled';
  if (m.matchIsFinished && final) status = 'final';
  else if (age >= 0) status = age < 5 * 3600e3 ? 'live' : 'postponed';

  let hs: number | null = null;
  let as: number | null = null;
  if (status === 'final') {
    // Steht im Endstand weniger als nach einem früheren Abschnitt, wurde er nicht eingetragen. Dann zählt der letzte bekannte Stand.
    const known = [...results, ...goals.slice(-1).map((g) => ({ pointsTeam1: g.scoreTeam1, pointsTeam2: g.scoreTeam2 }))];
    const broken = results.some((r) => r.pointsTeam1 > final.pointsTeam1 && r.pointsTeam2 > final.pointsTeam2);
    hs = broken ? Math.max(...known.map((r) => r.pointsTeam1)) : final.pointsTeam1;
    as = broken ? Math.max(...known.map((r) => r.pointsTeam2)) : final.pointsTeam2;
  } else if (status === 'live' && (goals.length || results.length || age < 75 * 60e3)) { // Trägt nach 75 Minuten niemand etwas ein, ist der Stand unbekannt und nicht 0:0.
    const g = goals.at(-1);
    hs = Math.max(g?.scoreTeam1 ?? 0, ...results.map((r) => r.pointsTeam1));
    as = Math.max(g?.scoreTeam2 ?? 0, ...results.map((r) => r.pointsTeam2));
  }

  let h = 0;
  let a = 0;
  const list: Goal[] = goals.map((g) => {
    const side = g.scoreTeam1 > h ? 'home' : g.scoreTeam2 > a ? 'away' : null;
    h = g.scoreTeam1;
    a = g.scoreTeam2;
    return {
      minute: g.matchMinute ?? null,
      side,
      name: (g.goalGetterName ?? '').replace(/\s+/g, ' ').trim() || null,
      hs: h,
      as: a,
      note: g.isOwnGoal ? 'Eigentor' : g.isPenalty ? 'Elfmeter' : null,
    };
  });

  return {
    id: `o${m.matchID}`,
    round: m.group?.groupOrderID ?? null,
    roundName: m.group?.groupName ?? null,
    utc,
    home: { name: m.team1.teamName, short: m.team1.shortName, icon: m.team1.teamIconUrl },
    away: { name: m.team2.teamName, short: m.team2.shortName, icon: m.team2.teamIconUrl },
    status,
    hs,
    as,
    decided: status === 'final' ? (so ? 'SO' : ot ? 'OT' : null) : null,
    goals: list,
    venue: m.location?.locationStadium || null,
  };
}
