export type Status = 'scheduled' | 'live' | 'final' | 'postponed';
export type Side = 'home' | 'away';

export interface Team { slug: string; name: string; short: string; nick?: string; colors: string[]; links?: { label: string; url: string }[] }
export interface Goal { minute: number | null; side: Side | null; name: string | null; hs: number; as: number; note: string | null }
export interface Match {
  id: string;
  round: number | null;
  roundName: string | null;
  utc: string;
  home: string;
  away: string;
  status: Status;
  hs: number | null;
  as: number | null;
  /** null: reguläre Spielzeit, OT: Verlängerung, SO: Penaltyschießen */
  decided: 'OT' | 'SO' | null;
  /** Uhrzeit ist noch ein Platzhalter der Quelle */
  tentative?: boolean;
  goals: Goal[];
  venue: string | null;
}
/** Sportarten mit Vereinen und Tabelle */
export type Sport = 'football' | 'hockey' | 'handball';
export interface Zone { to: number; label?: string }
export type Stage = 'quarter' | 'semi' | 'final' | 'title';
/** Ziel der Saisonprognose: Plätze `from` bis `to`, oder eine Runde der Playoffs */
export interface Target { label: string; from?: number; to?: number; stage?: Stage; /** false: zweite Mannschaften dürfen nicht */ reserves?: boolean }
/** Häufigkeit jedes Platzes am Saisonende, erster Platz zuerst */
export interface Forecast { points: number; ranks: number[]; quarter?: number; semi?: number; final?: number; title?: number }
/** Playoffbaum: geschätzte Setzliste und Chance auf den Seriensieg, odds[nötige Siege][Besserer][Schlechterer] nach Platz in `order` */
export interface Bracket { order: string[]; byes: number; wins: number[]; odds: Record<number, number[][]> }
export interface League {
  key: string;
  name: string;
  sport: Sport;
  provider: 'openligadb' | 'thesportsdb';
  season: number;
  updatedAt: string;
  zones: Zone[];
  /** Teilung nach dem Grunddurchgang: die ersten `size` Vereine spielen unter sich weiter */
  split?: { after: number; size: number };
  /** Bei Punktgleichheit zählt zuerst der direkte Vergleich */
  duel?: boolean;
  adjustments: Record<string, number>;
  goals?: Target[];
  /** je Verein, fehlt zu Saisonbeginn und nach dem letzten Spieltag */
  forecast?: Record<string, Forecast>;
  bracket?: Bracket;
  teams: Team[];
  matches: Match[];
}
export interface NewsItem {
  title: string;
  url: string;
  source: string;
  date: string;
  kind: 'article' | 'video';
  video?: string;
  /** Weitere Medien mit derselben Meldung */
  also?: { source: string; url: string }[];
}
export interface NewsFile { updatedAt: string; items: NewsItem[] }
export interface Index { updatedAt: string; leagues: { key: string; name: string; sport: Sport; teams: Team[] }[] }
