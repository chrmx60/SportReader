import { athleteField, athleteSlug, isTeamwork, type Athlete, type AthleteMatch, type AthleteResult } from './athletes.ts';
import { isDone, isRunning, type Ranking, type RankingRow, type Series, type SeriesEvent } from './series.ts';

/* Was auf der Seite eines Sportlers und auf der Startseite steht, aus seinen Ergebnissen und den Daten der Sportart. */

const TENNIS = ['atp', 'wta'];
const GOLF = ['golf', 'lpga'];

export interface Standing { series: string; table: Ranking; row: RankingRow; /** Chance auf den Sieg der Wertung */ chance?: number }
export function standingsOf(slug: string, list: Series[]): Standing[] {
  const out: Standing[] = [];
  for (const s of list) for (const table of s.rankings) {
    // Die Weltrangliste im Golf steht in zwei Touren.
    if (isTeamwork(table.name) || out.some((o) => o.table.name === table.name)) continue;
    const row = table.rows.find((r) => athleteSlug(s.key, r.name) === slug);
    if (row) out.push({ series: s.key, table, row, chance: s.forecast?.find((f) => f.name === table.name)?.rows.find((r) => r.name === row.name)?.chances[0] });
  }
  return out;
}

export interface Ahead { title: string; /** nur der nächste Höhepunkt, ob sie oder er startet, ist offen */ open?: boolean; events: { series: string; event: SeriesEvent }[] }
/**
 * Die nächsten Termine. Meldelisten gibt es nicht, deshalb heißt nur sicher so, was sicher ist:
 * in der Formel 1 und der MotoGP fährt das ganze Feld, im Tennis steht der Name im Turnierbaum.
 */
export function aheadOf(slug: string, a: Athlete, list: Series[], now = Date.now()): Ahead | null {
  const field = athleteField(slug);
  const all = list.flatMap((s) => s.events.filter((e) => !isDone(e, now) && !e.minor && !e.cancelled).map((event) => ({ series: s.key, event }))).sort((x, y) => x.event.start.localeCompare(y.event.start));
  const pick = (title: string, n: number, ok: (e: SeriesEvent) => boolean = () => true, open = false): Ahead | null => {
    const events = all.filter((x) => ok(x.event)).filter((x, i, l) => l.findIndex((y) => y.event.name === x.event.name && y.event.end === x.event.end && y.event.what === x.event.what) === i).slice(0, n);
    return events.length ? { title, events, open } : null;
  };
  if (field === 'f1' || field === 'motogp') return pick('Nächstes Rennen', 1);
  if (TENNIS.includes(field)) {
    const entered = new Set(a.results.filter((r) => r.on).map((r) => r.e.id));
    const own = entered.size ? pick('', 2, (e) => entered.has(e.id)) : null;
    return own ? { ...own, title: own.events.some((x) => isRunning(x.event, now)) ? 'Läuft gerade' : 'Nächster Start' } : pick('Nächstes großes Turnier', 1, (e) => e.level === 'Grand Slam', true);
  }
  if (GOLF.includes(field)) return pick('Nächstes Major', 1, (e) => e.level === 'Major', true);
  const fits = (e: SeriesEvent) => !isTeamwork(e.what) && (!e.group || !a.group || e.group === a.group);
  if (field === 'radsport') return pick('Nächste Rennen', 2, fits);
  // Im Wintersport nur, wo sie oder er in dieser Saison schon am Start war.
  const done = new Set(a.results.map((r) => r.e.what));
  return pick('Nächste Rennen', 3, (e) => fits(e) && done.has(e.what));
}

export const isWin = (r: AthleteResult) => r.p === 1;
const stageWins = (r: AthleteResult) => (r.x ?? []).filter(([n, p]) => p === 1 && /Etappe|Prolog/.test(n)).length;

/** Wie es ausging, kurz */
export function outcomeOf(r: AthleteResult): string {
  if (r.round) return r.p === 1 ? 'Titel' : r.on ? 'Noch dabei' : r.round;
  if (r.p != null) return `${r.p}.`;
  return r.v ?? '';
}
/** Was sonst noch war: Qualifying, Sprint, Etappensiege */
export function extraOf(r: AthleteResult): string {
  const stages = stageWins(r);
  const other = (r.x ?? []).filter(([n]) => !/Etappe|Prolog/.test(n)).map(([n, p]) => `${n} ${p}.`);
  return [r.w, ...other, stages > 0 && `${stages} ${stages === 1 ? 'Etappensieg' : 'Etappensiege'}`].filter(Boolean).join(', ');
}

/** Ergebnisse, die etwas aussagen. Eine Rundfahrt ohne Platz und ohne Etappensieg bleibt weg. */
export const telling = (a: Athlete) => a.results.filter((r) => outcomeOf(r) || stageWins(r));

/** Zahlen der laufenden oder letzten Saison. Gezählt wird nur, was die Quellen vollständig führen. */
export function balanceOf(slug: string, a: Athlete): { season: number; rows: [string, string][] } | null {
  const field = athleteField(slug);
  const season = Math.max(...a.results.filter((r) => r.p !== undefined || r.x || r.m?.some((m) => m.w != null)).map((r) => r.e.season));
  if (!Number.isFinite(season)) return null;
  const list = a.results.filter((r) => r.e.season === season);
  const count = (ok: (r: AthleteResult) => boolean) => list.filter(ok).length;
  const rows: [string, number | string][] = [];
  if (TENNIS.includes(field)) {
    const slam = list.filter((r) => r.e.level === 'Grand Slam' && !r.w).flatMap((r) => r.m ?? []).filter((m) => m.w != null && m.n !== 'kampflos');
    const won = slam.filter((m) => m.w).length;
    rows.push(['Titel', count((r) => !r.w && isWin(r))], ['Verlorene Endspiele', count((r) => !r.w && r.p === 2)], ['Titel im Doppel', count((r) => r.w === 'Doppel' && isWin(r))], ['Bei Grand Slams', slam.length ? `${won} ${won === 1 ? 'Sieg' : 'Siege'}, ${slam.length - won} ${slam.length - won === 1 ? 'Niederlage' : 'Niederlagen'}` : 0]);
  } else if (GOLF.includes(field)) {
    rows.push(['Siege', count(isWin)], ['Top 10 bei Majors', count((r) => r.e.level === 'Major' && r.p != null && r.p <= 10)]);
  } else {
    const stages = list.reduce((n, r) => n + stageWins(r), 0);
    const first = (name: string) => count((r) => !!r.x?.some(([n, p]) => n === name && p === 1));
    rows.push(['Siege', count(isWin) + stages], ['Davon Etappen', stages], ['Podestplätze', field === 'radsport' ? 0 : count((r) => r.p != null && r.p <= 3)], ['Siege im Sprint', first('Sprint')], ['Pole-Positions', field === 'f1' ? first('Qualifying') : 0]);
  }
  const shown = rows.filter(([, n]) => n).map(([k, n]) => [k, String(n)] as [string, string]);
  return shown.length ? { season, rows: shown } : null;
}

export const matchesOf = (a: Athlete): { r: AthleteResult; m: AthleteMatch }[] => a.results.flatMap((r) => (r.m ?? []).map((m) => ({ r, m })));
