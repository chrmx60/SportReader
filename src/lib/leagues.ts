import list from '../../config/league-pages.json';

/* Auftritt der Ligen: Logo, Farbe, Kanäle und Suchbegriffe für die News. Der Datenlauf liest dieselbe Datei. */
export interface LeagueInfo { key: string; short: string; colors: string[]; logo: string; links: { label: string; url: string }[] }
export const leagueInfo = (key: string) => (list as LeagueInfo[]).find((l) => l.key === key);
