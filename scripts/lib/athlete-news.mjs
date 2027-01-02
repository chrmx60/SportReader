/**
 * Nachrichtensuche für einzelne Sportler, auf Deutsch und Englisch.
 * Ergebnis wie newsConfig(): an sourceList() geben, als sources/<kürzel>.json ablegen, in der App pullNews(<kürzel>).
 */
import { fold } from '../../config/english.mjs';

const CONTEXT = {
  Tennis: /tennis|\bATP\b|\bWTA\b|Grand Slam|Wimbledon|Australian Open|French Open|US Open|Satz|Masters/i,
  Golf: /golf|\bPGA\b|\bLPGA\b|DP World|Ryder|Solheim|Masters/i,
  Motorsport: /Formel 1|Formula 1|\bF1\b|Grand Prix|Moto ?(GP|2|3)|Qualifying|Rennstall/i,
  Wintersport: /Ski|Biathl|Slalom|Weltcup|World Cup|Schanze|Tournee|Olympi/i,
  Radsport: /Rad(sport|profi|renn)|cycling|cyclist|Tour de France|Giro|Vuelta|Etappe|WorldTour|Cyclocross/i,
  Darts: /darts|\bPDC\b|Ally Pally|Alexandra Palace/i,
  Fußball: /Fu(ß|ss)ball|football|soccer|Bundesliga|Liga|Trainer|coach|Stürmer|striker|midfielder|goalkeeper|Torwart/i,
  Eishockey: /hockey|\bDEL2?\b|\bNHL\b/i,
  Handball: /handball|\bHBL\b|\bDHB\b/i,
  Basketball: /basketball|\bBBL\b|\bNBA\b|EuroLeague/i,
  Football: /\bNFL\b|football|quarterback|touchdown/i,
};
const WORD = { Motorsport: ['Rennen', 'racing'], Wintersport: ['Weltcup', 'World Cup'], Radsport: ['Radsport', 'cycling'], Fußball: ['Fußball', 'football'], Eishockey: ['Eishockey', 'hockey'], Football: ['NFL', 'NFL'] };
const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = (list) => new RegExp(`(?<![\\p{L}\\d])(${[...new Set(list.flatMap((t) => [t, fold(t)]))].map(escape).join('|')})(?!\\p{L}{2})`, 'u');

/** sport wie in config/series.json; en: englische Schreibweise, wenn sie anders ist (Medvedev); common: der Name ist so häufig, dass er die Sportart dazu braucht */
export function athleteNews({ name, en = name, last = name.trim().split(/\s+/).at(-1), sport, aliases = [], common = false }) {
  const [de, what] = WORD[sport] ?? [sport, sport];
  return {
    queries: [{ q: `"${name}" ${de}` }, { q: `"${fold(en)}" ${what}`, lang: 'en' }, { q: `"${name}"`, order: 'best' }, { q: `"${fold(en)}"`, lang: 'en', order: 'best' }],
    strong: common ? /$^/ : word([name, en, ...aliases]),
    weak: word([name, en, ...aliases, ...[last, en.split(' ').at(-1)].filter((n) => n.length > 3)]),
    context: CONTEXT[sport] ?? new RegExp(escape(sport), 'i'),
  };
}
