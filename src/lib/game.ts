import type { League, Match, NewsItem, Side, Team } from './types';

/** Werte eines Spiels aus dem Datenlauf, Format siehe docs/statistik-daten.md. */
export interface GameSide { t: number[]; p: GameRow[]; k: GameRow[] }
export interface GameRow { id: string; name: string; pos: 'G' | 'D' | 'F'; v: number[] }
export interface GameGoal { time: number; side: Side; by: { id: string; name: string } | null; assists: string[]; kind: 'EN' | 'PS' | 'PP' | 'SH' | null }
export interface Penalty { time: number; side: Side; by: { id: string; name: string } | null; min: number; /** stattdessen Penaltyschuss für den Gegner */ shot: boolean; code: string | null;
  /** sitzt sie statt des Bestraften ab */ served?: string | null;
  /** Ausgang des Penaltyschusses, null solange offen */ taken?: { scored: boolean; by: string | null } | null }
/** Auszeit, Torwart rein oder raus, Versuch im Penaltyschießen */
export interface Extra { time: number; kind: 'timeout' | 'in' | 'out' | 'hit' | 'miss'; side: Side; name: string | null }
export type Part = Record<'sog' | 'att' | 'xg' | 'slot' | 'saves' | 'blk' | 'pim' | 'ppn' | 'ppg' | 'fow', number>;
/** Ort in Metern vom Anspielpunkt, Heim greift nach rechts an. result: 1 gehalten, 2 vorbei, 3 geblockt, 4 Tor */
export interface Shot { time: number; side: Side; x: number; y: number; xg: number; result: number; by: string }
export interface GameFile {
  /** letzte bekannte Minute, nur während des Spiels */
  minute?: number;
  /** je Drittel, Verlängerung als viertes. Fehlt in Dateien vor dem 2.1.2027. */
  parts?: Record<Side, Part>[];
  penalties?: Penalty[];
  more?: Extra[];
  staff?: { referees: string[]; linesmen: string[]; coaches: (string | null)[] };
  scale: number | null;
  venue: string | null;
  crowd: number | null;
  /** aufsummierte erwartete Tore nach jeder Minute */
  xg: Record<Side, number[]>;
  goals: GameGoal[];
  cols: { t: string[]; p: string[]; k: string[] };
  home: GameSide;
  away: GameSide;
}

const berlin = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
export const gamePath = (league: League, m: Match) => `game/${league.key}/${berlin.format(new Date(m.utc))}-${m.home}`;

/** Spielstand nach jedem Drittel, bei Verlängerung mit viertem Eintrag. */
export function periods(goals: GameGoal[]): [number, number][] {
  const list: [number, number][] = [[0, 0], [0, 0], [0, 0]];
  for (const g of goals) {
    const at = g.time > 3600 ? 3 : Math.max(0, Math.ceil(g.time / 1200) - 1);
    (list[at] ??= [0, 0])[g.side === 'home' ? 0 : 1]++;
  }
  return list;
}

/* Artikel und Videos zum Spiel. Die News nennen kein Spiel, also zählen Gegner im Titel und Zeitpunkt. */
const COMMON = new Set(['club', 'sport', 'verein', 'sankt', 'rot-weiss', 'eintracht', 'borussia', 'fortuna', 'union', 'bull', 'grizzlys', 'viktoria', 'sportfreunde']);
const parts = (t: Team) => `${t.name} ${t.short} ${t.nick ?? ''}`.split(/[\s.]+/).filter((w) => (w.length >= 4 || /^[A-Z]{3}$/.test(w) && !/^(TSV|TSG|SSV|VfB|VfL|MSV|DSC|DJK|SCR|ERC|EHC)$/.test(w)) && !COMMON.has(w.toLowerCase()));
const stem = (w: string) => (w.length > 6 ? w.replace(/(en|er)$/, '') : w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** „Schwenningen“ findet auch „Schwenninger“. Wörter, die beide Vereine tragen, zählen nicht. */
export function mention(team: Team, other: Team): RegExp {
  const taken = new Set(parts(other).map((w) => w.toLowerCase()));
  const words = parts(team).filter((w) => !taken.has(w.toLowerCase()));
  return new RegExp(`(?<![\\p{L}\\d])(${(words.length ? words : [team.name]).map(stem).join('|')})`, 'iu');
}

const OLD = /\bvor \d+ Jahren|\b(19\d\d|20[01]\d)\b|^\d\d?\.\d\d?\.\d{4}:/i;
const REPORT = /Heimsieg|Auswärtssieg|Niederlage|Derby|nach dem Spiel|\b(gewinn|verlier|besieg|unterlieg|schlägt|schlagen)/i;
const PREVIEW = /Free[- ]?TV|Livestream|live stream|TV oder Stream|predict|Prognose|Anstoßzeit/i;
const HOUR = 36e5;

/** Neueste zuerst. Nach dem Spiel zählen Berichte, Vorschauen fallen weg. */
export function aboutMatch(league: League, m: Match, news: Partial<Record<Side, NewsItem[]>>): NewsItem[] {
  const start = Date.parse(m.utc);
  const done = m.status === 'final';
  const team = (s: string) => league.teams.find((t) => t.slug === s)!;
  const [home, away] = [team(m.home), team(m.away)];
  const names = { home: mention(home, away), away: mention(away, home) };
  const score = new RegExp(`(?<!\\d)(${m.hs}:${m.as}|${m.as}:${m.hs})(?!\\d)`);
  const rest = league.teams.filter((t) => t !== home && t !== away);
  const found = new Map<string, NewsItem>();
  for (const side of ['home', 'away'] as Side[]) {
    const [own, other] = side === 'home' ? [names.home, names.away] : [names.away, names.home];
    const others = rest.map((t) => mention(t, side === 'home' ? home : away));
    for (const i of news[side] ?? []) {
      const age = (Date.parse(i.date) - start) / HOUR;
      // Manche Quellen melden die Zeit viele Stunden zu früh, deshalb beginnt „danach“ vor dem Anpfiff.
      if (age < (done && i.kind === 'article' ? -24 : -96) || age > 72 || OLD.test(i.title) || (done && PREVIEW.test(i.title))) continue;
      const foreign = others.some((o) => o.test(i.title));
      const report = done && age > -8 && age < 30 && (score.test(i.title) || REPORT.test(i.title));
      if (other.test(i.title) ? foreign && !own.test(i.title) : foreign || !report) continue;
      const key = i.title.toLowerCase().replace(/[^\p{L}\d]/gu, '');
      if (!found.has(key)) found.set(key, i);
    }
  }
  return [...found.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/* Kürzel der Liga für Strafen */
const FOULS: Record<string, string> = {
  HOLD: 'Halten', DELAY: 'Spielverzögerung', 'HI-ST': 'Hoher Stock', TRIP: 'Beinstellen', ROUGH: 'Übertriebene Härte', SLASH: 'Stockschlag', HOOK: 'Haken',
  BOARD: 'Bandencheck', 'CHE-H': 'Check gegen den Kopf', 'CHE-B': 'Check von hinten', ELBOW: 'Ellbogencheck', CROSS: 'Stockcheck', INTRF: 'Behinderung',
  'TOO-M': 'Zu viele Spieler auf dem Eis', 'UN-SP': 'Unsportliches Verhalten', FIST: 'Faustkampf', 'HO-ST': 'Halten des Stocks', 'GK-INTRF': 'Behinderung des Torhüters',
  KNEE: 'Kniecheck', DIVE: 'Schwalbe', GM: 'Spieldauer', ABUSE: 'Beleidigung', CHARG: 'Unkorrekter Körperangriff', 'HANDL-PUCK': 'Handspiel',
  'IL-EQ': 'Unerlaubte Ausrüstung', KICK: 'Tritt', 'THR-S': 'Stockwurf',
};
export const foul = (code: string | null) => FOULS[code ?? ''] ?? null;
/** Zweite Zeile zu einer Strafe: wer sie absitzt oder wie der Penaltyschuss ausging. */
export const aftermath = ({ served, taken }: Penalty) => (taken ? (taken.by ? `${taken.by} ${taken.scored ? 'trifft' : 'vergibt'}` : taken.scored ? 'verwandelt' : 'vergeben') : served ? `abgesessen von ${served}` : null);
export const sentence = (p: Penalty) => (p.shot ? 'Penaltyschuss' : p.min >= 20 ? 'Spieldauer' : p.min ? `${p.min} Min.` : 'Strafe');
