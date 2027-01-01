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
export interface Zone { to: number; label?: string }
export interface League {
  key: string;
  name: string;
  sport: 'football' | 'hockey';
  provider: 'openligadb' | 'thesportsdb';
  season: number;
  updatedAt: string;
  zones: Zone[];
  /** Teilung nach dem Grunddurchgang: die ersten `size` Vereine spielen unter sich weiter */
  split?: { after: number; size: number };
  adjustments: Record<string, number>;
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
export interface Index { updatedAt: string; leagues: { key: string; name: string; sport: string; teams: Team[] }[] }
