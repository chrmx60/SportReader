export type Status = 'scheduled' | 'live' | 'final' | 'postponed';
export type Side = 'home' | 'away';

export interface Team { slug: string; name: string; short: string; nick?: string; colors: string[]; links?: { label: string; url: string }[];
  /** Logo eines Vereins, den config/logos.json nicht kennt */
  logo?: string;
  /** Kürzel der Flagge in public/flags, für Nationalteams und Einzelsportler */
  flag?: string;
  /** Kurzform für enge Stellen: GER, Littler */
  code?: string;
  /** steht noch nicht fest, der Name sagt, woher das Team kommt */
  open?: boolean }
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
  /** Stand je Viertel oder Halbzeit, einzeln gezählt */
  periods?: [number, number][];
  venue: string | null;
}
/** Sportarten mit Vereinen und Tabelle */
export type Sport = 'football' | 'hockey' | 'handball' | 'basketball' | 'american' | 'darts';
export interface Zone { to: number; label?: string }
export type Stage = 'division' | 'playoffs' | 'eighth' | 'quarter' | 'semi' | 'final' | 'title' | 'up';
/** Ziel der Saisonprognose: Plätze `from` bis `to`, oder eine Runde der Playoffs */
export interface Target { label: string; from?: number; to?: number; stage?: Stage; /** false: zweite Mannschaften dürfen nicht */ reserves?: boolean }
/** Häufigkeit jedes Platzes am Saisonende, erster Platz zuerst. In NFL und NHL ist es der Platz in der Division. */
export interface Forecast extends Partial<Record<Stage, number>> { points: number; ranks: number[] }
/** Playoffbaum: geschätzte Setzliste und Chance auf den Seriensieg, odds[nötige Siege][Besserer][Schlechterer] nach Platz in `order` */
export interface Bracket { order: string[]; byes: number; wins: number[]; odds: Record<number, number[][]> }
export interface League {
  key: string;
  name: string;
  sport: Sport;
  /** Wettbewerb neben der Liga, etwa ein Europapokal */
  cup?: boolean;
  /** Kurzform für Spielzeilen */
  short?: string;
  provider: 'openligadb' | 'thesportsdb';
  season: number;
  /** Liga und Saison für die Abfrage laufender Spiele bei TheSportsDB */
  live?: string;
  updatedAt: string;
  zones: Zone[];
  /** Teilung nach dem Grunddurchgang: die ersten `size` Vereine spielen unter sich weiter */
  split?: { after: number; size: number };
  /** Bei Punktgleichheit zählt zuerst der direkte Vergleich */
  duel?: boolean;
  /** Bei Punktgleichheit zählen zuerst die Siege in regulärer Spielzeit, dann alle Siege (Champions Hockey League) */
  wins?: boolean;
  /** Gruppen und K.-o.-Runden, wenn der Wettbewerb keine gemeinsame Tabelle hat */
  stages?: CupStage[];
  /** Playoffs in Serien: so viele Siege sind nötig, für alle Runden oder je Runde. Fehlt eine, ist es ein einzelnes Spiel. */
  series?: number | Record<string, number>;
  /** In Korbdifferenz und Körben zählen nur die vier Viertel, nicht die Verlängerung (EuroLeague) */
  regulation?: boolean;
  /** NFL und NHL: Conferences mit ihren Divisionen */
  conferences?: { name: string; divisions: { name: string; teams: string[] }[] }[];
  /** So viele je Division und so viele Wild Cards je Conference kommen in die Playoffs */
  spots?: { division: number; wild: number };
  adjustments: Record<string, number>;
  goals?: Target[];
  /** je Verein, fehlt zu Saisonbeginn und nach dem letzten Spieltag */
  forecast?: Record<string, Forecast>;
  bracket?: Bracket;
  teams: Team[];
  matches: Match[];
}
/** Abschnitt eines Turniers: Gruppen oder K.-o.-Runde */
export interface CupStage {
  name: string;
  groups?: { name: string; teams: string[] }[];
  /** So viele je Gruppe kommen weiter */
  advance?: number;
  /** Ergebnisse gegen Teams aus derselben Vorrundengruppe zählen mit */
  carry?: boolean;
  knockout?: boolean;
  /** Turnierbaum, soweit er vorab feststeht: je Runde die Paarungen von oben nach unten */
  plan?: { name: string; slots: [string, string][] }[];
  /** Duell i und i+1 führen immer ins selbe nächste Duell, es wird nicht neu gesetzt oder gelost */
  fixed?: boolean;
}
export interface Cup { sport: Sport; season: number; start?: string; end?: string; place?: string; own?: string; teams: Team[]; matches: Match[]; stages?: CupStage[] }
export interface NewsItem {
  title: string;
  url: string;
  source: string;
  date: string;
  kind: 'article' | 'video';
  video?: string;
  /** Vorschaubild aus dem Feed */
  image?: string;
  /** Weitere Medien mit derselben Meldung */
  also?: { source: string; url: string }[];
}
export interface NewsFile { updatedAt: string; items: NewsItem[] }
export interface Index { updatedAt: string; leagues: { key: string; name: string; sport: Sport; cup?: boolean; season?: number; teams: Team[] }[]; /** Vereine, die gerade in keiner Liga der App stehen */ former?: Team[]; /** Turniere aus config/series.json mit den Vereinen, die dort spielen */ cups?: Record<string, string[]> }
