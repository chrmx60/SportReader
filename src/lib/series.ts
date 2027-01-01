import list from '../../config/series.json' with { type: 'json' };
import type { IconName } from '../ui/icons';
import type { Cup } from './types';

/* Sportarten ohne Vereine: Rennserien, Touren, Weltcups. Format: docs/sportarten.md */

export interface SeriesInfo {
  key: string; name: string; short: string; sport: string; colors: string[]; logo?: string;
  /** Buchstaben statt eines Logos */
  mark?: string;
  /** Turnier mit Begegnungen statt Terminen */
  cup?: boolean;
  /** Wie ein Termin heißt, für die Überschriften: Rennen, Turnier */
  event: string;
  /** statt eines Logos */
  icon?: IconName;
  /** Viele Turniere, oft mehrere gleichzeitig. Die Kategorien stehen im Filter des Kalenders. */
  tour?: string[];
  /** Was im Kalender-Abo steht, wenn es nicht alles ist */
  subscribe?: string;
  source: { name: string; url: string; license?: string };
  links?: { label: string; url: string }[];
}
/** Alle Kürzel. Sie teilen sich die gespeicherte Auswahl mit den Vereinen und dürfen keinem gleichen. */
export const SERIES = list as SeriesInfo[];
export const seriesOf = (key: string) => SERIES.find((s) => s.key === key);

export interface Session { name: string; start: string; end: string; /** entscheidet den Termin */ main?: boolean; /** Training und Ähnliches */ minor?: boolean;
  /** Nur der Tag steht fest, etwa bei Etappen */ allDay?: boolean; sub?: string; winner?: string }
export interface SeriesEvent {
  id: string; season: number; name: string; place?: string;
  /** Wettbewerb, wenn ein Termin genau einer ist: Abfahrt Männer */
  what?: string; group?: 'Männer' | 'Frauen' | 'Mixed';
  /** Kategorie (Grand Slam, Major), dazu eine Zeile für die Seite des Turniers */
  level?: string; note?: string;
  /** gehört ins Kalender-Abo, wenn dort nicht alles steht */
  big?: boolean;
  /** Ohne `sessions` zählen nur die Tage, nicht die Uhrzeit. */
  start: string; end: string;
  cancelled?: boolean;
  /** Test oder Vorbereitung, zählt nicht */
  minor?: boolean;
  sessions?: Session[];
  /** die ersten drei */
  top?: string[];
}
export interface RankingRow { rank: number; name: string; sub?: string; points: number; /** statt der Punkte, etwa der Rückstand */ value?: string }
export interface Ranking { name: string; season: number | string; /** Stichtag einer Weltrangliste, sonst gilt die Saison */ date?: string; /** Nachkommastellen */ digits?: number; /** gehört auf die erste Seite, sonst nur die erste */ lead?: boolean; rows: RankingRow[] }
/** Chancen auf den Endstand einer Wertung, je Ziel in `goals` eine Zahl in `chances` */
export interface Outlook { name: string; goals: string[]; /** Rennen, die noch kommen */ left: number; rows: { name: string; sub?: string; points: number; chances: number[] }[] }
export interface Series { key: string; updatedAt: string; events: SeriesEvent[]; rankings: Ranking[]; forecast?: Outlook[]; cup?: Cup }

export interface ResultRow { pos: number | null; name: string; sub?: string; value?: string }
/** Ergebnisse eines Termins, das wichtigste zuerst */
export interface EventFile { parts: { name: string; rows: ResultRow[] }[]; draw?: Draw; /** Endspiele ohne Turnierbaum, etwa im Doppel */ finals?: { name: string; a: string[]; b: string[]; score: string }[] }

export interface DrawPlayer { name: string; short?: string; flag?: string; seed?: number }
/** `p`: Plätze in `players`, -1 solange offen. `sets`: Spiele je Satz, dazu die Punkte des Verlierers im Tiebreak. */
export interface DrawMatch { p: [number, number]; sets: [number, number, number?][]; win: 0 | 1 | null; note?: string }
/** Turnierbaum, jede Runde von oben nach unten. null: Freilos */
export interface Draw { players: DrawPlayer[]; rounds: { name: string; matches: (DrawMatch | null)[] }[] }

/** Ohne Uhrzeit läuft ein Termin bis zum Ende des Tages. */
const spare = (e: SeriesEvent) => (e.sessions?.length ? 0 : 12 * 36e5);
export const isDone = (e: SeriesEvent, now = Date.now()) => !!e.cancelled || !!e.top || Date.parse(e.end) + spare(e) < now;
export const isRunning = (e: SeriesEvent, now = Date.now()) => !isDone(e, now) && Date.parse(e.start) - spare(e) <= now;
/** Dasselbe Turnier im Jahr davor: Die Kennung beginnt mit der Saison. */
export const yearBefore = (s: Series, e: SeriesEvent) => s.events.find((x) => x.id === `${e.season - 1}${e.id.slice(4)}` && x.top);
/** Hat Uhrzeiten, nicht nur Tage */
export const isTimed = (e: SeriesEvent) => !!e.sessions?.length && !e.sessions[0].allDay;
export const isOn = (x: { start: string; end: string; allDay?: boolean }, now = Date.now()) => !x.allDay && Date.parse(x.start) <= now && now < Date.parse(x.end);
/** Zeitpunkt, der für den Termin steht: das Rennen, sonst der Beginn */
export const moment = (e: SeriesEvent) => (e.sessions?.find((s) => s.main) ?? e).start;
export const nextEvent = (s: Series) => s.events.find((e) => !isDone(e) && !e.minor) ?? s.events.find((e) => !isDone(e));
export const lastEvent = (s: Series) => s.events.findLast((e) => e.top);
