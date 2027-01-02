/* Einzelsportler: Kürzel und Datenformat. Nutzen der Datenlauf (scripts/lib/athletes.mjs) und die App gemeinsam. */

/** Felder, in denen ein Name eindeutig ist. PGA Tour und DP World Tour teilen sich eines, dort spielen dieselben Leute. */
export const FIELDS: Record<string, { sport: string; /** für die News-Suche, sonst `sport` */ news?: string; series: string[] }> = {
  atp: { sport: 'Tennis', series: ['atp'] },
  wta: { sport: 'Tennis', series: ['wta'] },
  golf: { sport: 'Golf', series: ['pga-tour', 'dp-world-tour'] },
  lpga: { sport: 'Golf', series: ['lpga-tour'] },
  f1: { sport: 'Formel 1', news: 'Motorsport', series: ['f1'] },
  motogp: { sport: 'MotoGP', news: 'Motorsport', series: ['motogp'] },
  radsport: { sport: 'Radsport', series: ['radsport'] },
  skialpin: { sport: 'Ski alpin', news: 'Wintersport', series: ['skialpin'] },
  skispringen: { sport: 'Skispringen', news: 'Wintersport', series: ['skispringen'] },
  biathlon: { sport: 'Biathlon', news: 'Wintersport', series: ['biathlon'] },
};
const fieldOf = (series: string) => Object.keys(FIELDS).find((f) => FIELDS[f].series.includes(series));

const LETTERS: Record<string, string> = { ß: 'ss', ø: 'o', ł: 'l', æ: 'ae', œ: 'oe', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
export const nameKey = (name: string) => name.toLowerCase().replace(/[ßøłæœđðþı]/g, (c) => LETTERS[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Zwei Bindestriche hat kein Verein und keine Liga. So passt das Kürzel in Auswahl und Teilen-Link. */
export const isAthlete = (slug: string) => slug.includes('--');
export const athleteField = (slug: string) => slug.split('--')[0];
export const athleteSlug = (series: string, name: string) => { const f = fieldOf(series); return f && `${f}--${nameKey(name)}`; };

/** Wertungen, Ergebnisse und Wettbewerbe, in denen Mannschaften oder Länder stehen */
export const isTeamwork = (title = '') => /^Nationen|^Teams?\b|Teamwertung|^Hersteller|Staffel|^Mannschaft|^Mixed/i.test(title);

export interface AthleteEvent { id: string; series: string; season: number; name: string; what?: string; start: string; end: string; level?: string }
/** Platz oder Runde bei einem Termin */
export interface AthleteResult {
  e: AthleteEvent;
  /** Platz. null: dabei, aber ohne Platz (`v` nennt den Grund) */
  p?: number | null;
  v?: string;
  /** was es war, wenn es nicht der Termin selbst ist: Moto2, Staffel, Doppel */
  w?: string;
  /** weitere Plätze am selben Wochenende oder bei einer Rundfahrt: [Name, Platz] */
  x?: [string, number][];
  /** Tennis: letzte erreichte Runde. `on`: noch im Turnier */
  round?: string; on?: boolean;
  /** Tennis, neueste Begegnung zuerst */
  m?: AthleteMatch[];
}
/** Gegner, Sätze aus eigener Sicht, gewonnen? */
export interface AthleteMatch { r: string; o: string; s: [number, number, number?][]; w: boolean | null; n?: string }
export interface Athlete {
  name: string;
  /** Team oder Land, wie es in der Wertung steht */
  sub?: string;
  flag?: string;
  group?: 'Männer' | 'Frauen';
  /** Nummer bei Wikidata, Bild bei Wikimedia Commons */
  item?: string; image?: string;
  /** neueste zuerst */
  results: AthleteResult[];
}
/** athletes/index.json für die Suche: Kürzel, Name, Zeile darunter, Bild, Flagge, Nummer bei Wikidata. Bekannteste zuerst. */
export type AthleteHit = [slug: string, name: string, sub: string, image: string | 0, flag: string | 0, item: string | 0];
