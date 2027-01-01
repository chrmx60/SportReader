import type { Values } from './teamstats';
import type { Sport } from './types';

export type Kind = 'p' | 'k' | 't';
export interface Metric {
  id: string;
  label: string;
  /** Spaltenkopf, höchstens etwa zehn Zeichen */
  short?: string;
  group: string;
  value: (v: Values) => number | null;
  /** n: ganze Zahl, d: zwei Stellen, e: eine Stelle, p: Prozent, s: mit Vorzeichen, t: Minuten:Sekunden */
  format: 'n' | 'd' | 'e' | 'p' | 's' | 't';
  /** Weniger ist besser */
  low?: boolean;
  /** Quote oder Schnitt: zählt im Ligavergleich erst ab einer Mindestzahl an Spielen */
  rate?: boolean;
  /** Nur was sich nicht von selbst versteht */
  info?: string;
}

const div = (a: number, b: number, f = 1) => (b > 0 ? (a / b) * f : null);
const per60 = (key: (v: Values) => number, toi = 'toi') => (v: Values) => div(key(v), v[toi], 3600);
const share = (a: string, b: string) => (v: Values) => div(v[a], v[a] + v[b], 100);
const relative = (f: string, a: string) => (v: Values) => {
  const on = div(v[f], v[f] + v[a], 100), off = div(v[`off${f}`], v[`off${f}`] + v[`off${a}`], 100);
  return on == null || off == null ? null : on - off;
};
const pts = (v: Values) => v.g + v.a1 + v.a2;
const tries = (v: Values) => v.sog + v.miss + v.bkd;

const XG = 'Erwartete Tore schätzen für jeden Schuss, wie oft er im Schnitt ins Tor geht, nach Entfernung, Winkel, Nachschuss und Überzahl.';
const CORSI = 'Anteil an allen Schussversuchen bei 5 gegen 5, während der Spieler auf dem Eis ist. Über 50 heißt: Sein Team schießt öfter als der Gegner.';

export const SKATER: Metric[] = [
  { id: 'pts', label: 'Punkte', group: 'Scorerwerte', format: 'n', value: pts },
  { id: 'g', label: 'Tore', group: 'Scorerwerte', format: 'n', value: (v) => v.g },
  { id: 'a', label: 'Vorlagen', group: 'Scorerwerte', format: 'n', value: (v) => v.a1 + v.a2 },
  { id: 'a1', label: 'Erste Vorlagen', group: 'Scorerwerte', format: 'n', value: (v) => v.a1 },
  { id: 'ppg', label: 'Punkte pro Spiel', group: 'Scorerwerte', format: 'd', rate: true, value: (v) => div(pts(v), v.gp) },
  { id: 'p60', label: 'Punkte pro 60 Min.', group: 'Scorerwerte', format: 'd', rate: true, value: per60(pts) },
  { id: 'g60', label: 'Tore pro 60 Min.', group: 'Scorerwerte', format: 'd', rate: true, value: per60((v) => v.g) },
  { id: 'p560', label: 'Punkte pro 60 Min. bei 5 gegen 5', group: 'Scorerwerte', format: 'd', rate: true, value: per60((v) => v.p5, 'toi5') },
  { id: 'ppp', label: 'Punkte in Überzahl', group: 'Scorerwerte', format: 'n', value: (v) => v.ppg + v.ppa },
  { id: 'ppgoals', label: 'Tore in Überzahl', group: 'Scorerwerte', format: 'n', value: (v) => v.ppg },
  { id: 'shg', label: 'Tore in Unterzahl', group: 'Scorerwerte', format: 'n', value: (v) => v.shg },
  { id: 'gwg', label: 'Siegtore', group: 'Scorerwerte', format: 'n', value: (v) => v.gwg },
  { id: 'eng', label: 'Tore ins leere Tor', group: 'Scorerwerte', format: 'n', value: (v) => v.eng },

  { id: 'sog', label: 'Schüsse aufs Tor', group: 'Abschluss', format: 'n', value: (v) => v.sog },
  { id: 'sogg', label: 'Schüsse pro Spiel', group: 'Abschluss', format: 'd', rate: true, value: (v) => div(v.sog, v.gp) },
  { id: 'shp', label: 'Schussquote', group: 'Abschluss', format: 'p', rate: true, value: (v) => div(v.g, v.sog, 100) },
  { id: 'att60', label: 'Schussversuche pro 60 Min.', group: 'Abschluss', format: 'e', rate: true, value: per60(tries) },
  { id: 'ixg', label: 'Erwartete Tore', group: 'Abschluss', format: 'e', value: (v) => v.ixg, info: XG },
  { id: 'ixg60', label: 'Erwartete Tore pro 60 Min.', group: 'Abschluss', format: 'd', rate: true, value: per60((v) => v.ixg), info: XG },
  { id: 'gax', label: 'Tore über Erwartung', group: 'Abschluss', format: 's', value: (v) => v.g - v.eng - v.ixg, info: `${XG} Ein Plus heißt: Er trifft öfter als erwartet. Tore ins leere Tor zählen nicht.` },
  { id: 'slot', label: 'Abschlüsse aus dem Slot', group: 'Abschluss', format: 'n', value: (v) => v.slot },
  { id: 'hit', label: 'Anteil aufs Tor', group: 'Abschluss', format: 'p', rate: true, value: (v) => div(v.sog, tries(v), 100) },

  { id: 'cf', label: 'Corsi', group: 'Einfluss bei 5 gegen 5', format: 'p', rate: true, value: share('cf', 'ca'), info: CORSI },
  { id: 'cfr', label: 'Corsi im Teamvergleich', group: 'Einfluss bei 5 gegen 5', format: 's', rate: true, value: relative('cf', 'ca'), info: 'Corsi mit ihm auf dem Eis minus Corsi seines Teams ohne ihn, in Prozentpunkten.' },
  { id: 'xgf', label: 'Anteil erwarteter Tore', group: 'Einfluss bei 5 gegen 5', format: 'p', rate: true, value: share('xgf', 'xga'), info: XG },
  { id: 'xgfr', label: 'Erwartete Tore im Teamvergleich', group: 'Einfluss bei 5 gegen 5', format: 's', rate: true, value: relative('xgf', 'xga'), info: 'Anteil erwarteter Tore mit ihm auf dem Eis minus Anteil seines Teams ohne ihn, in Prozentpunkten.' },
  { id: 'gf', label: 'Anteil der Tore', group: 'Einfluss bei 5 gegen 5', format: 'p', rate: true, value: share('gf', 'ga') },
  { id: 'pdo', label: 'PDO', group: 'Einfluss bei 5 gegen 5', format: 'e', rate: true, info: 'Schussquote plus Fangquote seines Teams, während er auf dem Eis ist. Um 100 ist normal, deutlich darüber oder darunter gleicht sich meist wieder an.',
    value: (v) => (v.sf > 0 && v.sa > 0 ? 100 * (v.gf / v.sf + 1 - v.ga / v.sa) : null) },
  { id: 'pm', label: 'Plus/Minus', group: 'Einfluss bei 5 gegen 5', format: 's', value: (v) => v.plus - v.minus },

  { id: 'toi', label: 'Eiszeit pro Spiel', group: 'Eiszeit', format: 't', rate: true, value: (v) => div(v.toi, v.gp) },
  { id: 'toipp', label: 'In Überzahl pro Spiel', group: 'Eiszeit', format: 't', rate: true, value: (v) => div(v.toipp, v.gp) },
  { id: 'toish', label: 'In Unterzahl pro Spiel', group: 'Eiszeit', format: 't', rate: true, value: (v) => div(v.toish, v.gp) },
  { id: 'shifts', label: 'Wechsel pro Spiel', group: 'Eiszeit', format: 'e', rate: true, value: (v) => div(v.shifts, v.gp) },
  { id: 'shift', label: 'Dauer eines Wechsels', group: 'Eiszeit', format: 't', rate: true, value: (v) => div(v.toi, v.shifts) },
  { id: 'gp', label: 'Spiele', group: 'Eiszeit', format: 'n', value: (v) => v.gp },

  { id: 'fo', label: 'Bullyquote', group: 'Zweikampf', format: 'p', rate: true, value: (v) => (v.fow + v.fol >= 30 ? div(v.fow, v.fow + v.fol, 100) : null) },
  { id: 'fow', label: 'Gewonnene Bullys', group: 'Zweikampf', format: 'n', value: (v) => v.fow },
  { id: 'blk', label: 'Geblockte Schüsse', group: 'Zweikampf', format: 'n', value: (v) => v.blk },
  { id: 'blk60', label: 'Blocks pro 60 Min.', group: 'Zweikampf', format: 'd', rate: true, value: per60((v) => v.blk) },
  { id: 'pim', label: 'Strafminuten', group: 'Zweikampf', format: 'n', low: true, value: (v) => v.pim },
  { id: 'pen60', label: 'Kleine Strafen pro 60 Min.', group: 'Zweikampf', format: 'd', low: true, rate: true, value: per60((v) => v.pen) },
];

export const GOALIE: Metric[] = [
  { id: 'svp', label: 'Fangquote', group: 'Paraden', format: 'p', rate: true, value: (v) => div(v.sa - v.ga, v.sa, 100) },
  { id: 'gaa', label: 'Gegentorschnitt', group: 'Paraden', format: 'd', low: true, rate: true, value: per60((v) => v.ga) },
  { id: 'gsax', label: 'Verhinderte Tore', group: 'Paraden', format: 's', value: (v) => v.xga - v.ga, info: `${XG} Ein Plus heißt: Er hat weniger Tore kassiert, als die Schüsse erwarten ließen.` },
  { id: 'gsax60', label: 'Verhinderte Tore pro 60 Min.', group: 'Paraden', format: 's', rate: true, value: per60((v) => v.xga - v.ga), info: XG },
  { id: 'hdsv', label: 'Fangquote im Slot', group: 'Paraden', format: 'p', rate: true, value: (v) => div(v.hdsa - v.hdga, v.hdsa, 100) },
  { id: 'qs', label: 'Gute Starts', group: 'Paraden', format: 'p', rate: true, value: (v) => div(v.qs, v.gp, 100), info: 'Anteil der Spiele mit mindestens 90 Prozent Fangquote.' },
  { id: 'so', label: 'Zu null', group: 'Paraden', format: 'n', value: (v) => v.so },
  { id: 'gp', label: 'Spiele', group: 'Belastung', format: 'n', value: (v) => v.gp },
  { id: 'w', label: 'Siege', group: 'Belastung', format: 'n', value: (v) => v.w },
  { id: 'wp', label: 'Siegquote', group: 'Belastung', format: 'p', rate: true, value: (v) => div(v.w, v.w + v.l, 100) },
  { id: 'sa60', label: 'Schüsse pro 60 Min.', group: 'Belastung', format: 'e', rate: true, value: per60((v) => v.sa) },
  { id: 'xga60', label: 'Erwartete Gegentore pro 60 Min.', group: 'Belastung', format: 'd', rate: true, low: true, value: per60((v) => v.xga), info: XG },
  { id: 'toi', label: 'Gespielte Minuten', group: 'Belastung', format: 'n', value: (v) => v.toi / 60 },
];

const perGame = (k: string) => (v: Values) => div(v[k], v.m);
const quota = (k: string, of = 'm') => (v: Values) => div(v[k], v[of], 100);
const RESULTS: Metric[] = [
  { id: 'ppg', label: 'Punkte pro Spiel', group: 'Ergebnisse', format: 'd', value: perGame('pts') },
  { id: 'win', label: 'Siegquote', group: 'Ergebnisse', format: 'p', value: quota('wins') },
  { id: 'gf', label: 'Tore pro Spiel', group: 'Ergebnisse', format: 'd', value: perGame('gf') },
  { id: 'ga', label: 'Gegentore pro Spiel', group: 'Ergebnisse', format: 'd', low: true, value: perGame('ga') },
  { id: 'clean', label: 'Zu null', group: 'Ergebnisse', format: 'n', value: (v) => v.clean },
  { id: 'blank', label: 'Ohne eigenes Tor', group: 'Ergebnisse', format: 'n', low: true, value: (v) => v.blank },
  { id: 'big', label: 'Siege mit drei Toren oder mehr', group: 'Ergebnisse', format: 'n', value: (v) => v.big },
  { id: 'close', label: 'Gewonnene Spiele mit einem Tor Unterschied', group: 'Ergebnisse', format: 'p', value: quota('closew', 'close') },
  { id: 'rest', label: 'Restprogramm', group: 'Ergebnisse', format: 'd', low: true, value: (v) => v.rest ?? null, info: 'Punkte pro Spiel der Gegner, die noch kommen. Je niedriger, desto leichter.' },
];
const FOOTBALL: Metric[] = [
  { id: 'over', label: 'Spiele mit drei Toren oder mehr', group: 'Torverlauf', format: 'p', value: quota('over') },
  { id: 'both', label: 'Beide Teams treffen', group: 'Torverlauf', format: 'p', value: quota('both') },
  { id: 'led', label: 'Erstes Tor', group: 'Torverlauf', format: 'p', value: quota('led', 'timed') },
  { id: 'ledw', label: 'Siege nach 1:0', group: 'Torverlauf', format: 'p', value: quota('ledw', 'led') },
  { id: 'back', label: 'Punkte pro Spiel nach Rückstand', group: 'Torverlauf', format: 'd', value: (v) => div(v.behindp, v.behind) },
  { id: 'half2', label: 'Tore in Halbzeit zwei', group: 'Torverlauf', format: 'p', value: (v) => div(v.half2, v.half1 + v.half2, 100) },
  { id: 'late', label: 'Tore ab der 76. Minute', group: 'Torverlauf', format: 'n', value: (v) => (v.timed ? v.late : null) },
  { id: 'latea', label: 'Gegentore ab der 76. Minute', group: 'Torverlauf', format: 'n', low: true, value: (v) => (v.timed ? v.latea : null) },
];
const g = (k: string) => (v: Values) => div(v[k], v.gp);
const HOCKEY: Metric[] = [
  { id: 'sog', label: 'Schüsse pro Spiel', group: 'Angriff', format: 'e', value: g('sog') },
  { id: 'shp', label: 'Schussquote', group: 'Angriff', format: 'p', value: (v) => div(v.gf, v.sog, 100) },
  { id: 'xgf', label: 'Erwartete Tore pro Spiel', group: 'Angriff', format: 'd', value: g('xgf'), info: XG },
  { id: 'gax', label: 'Tore über Erwartung', group: 'Angriff', format: 's', value: (v) => (v.gp ? v.gf1 + v.gf2 + v.gf3 - v.eng - v.xgf : null), info: `${XG} Ein Plus heißt: Das Team trifft öfter als erwartet.` },
  { id: 'slot', label: 'Abschlüsse aus dem Slot pro Spiel', group: 'Angriff', format: 'e', value: g('slot') },
  { id: 'soga', label: 'Schüsse gegen pro Spiel', group: 'Abwehr', format: 'e', low: true, value: g('soga') },
  { id: 'svp', label: 'Fangquote', group: 'Abwehr', format: 'p', value: (v) => div(v.soga - (v.ga1 + v.ga2 + v.ga3 - v.enga), v.soga, 100) },
  { id: 'xga', label: 'Erwartete Gegentore pro Spiel', group: 'Abwehr', format: 'd', low: true, value: g('xga'), info: XG },
  { id: 'slota', label: 'Abschlüsse gegen aus dem Slot pro Spiel', group: 'Abwehr', format: 'e', low: true, value: g('slota') },
  { id: 'blk', label: 'Geblockte Schüsse pro Spiel', group: 'Abwehr', format: 'e', value: g('blk') },
  { id: 'cf', label: 'Corsi', group: 'Spiel bei 5 gegen 5', format: 'p', value: share('cf5', 'ca5'), info: 'Anteil an allen Schussversuchen bei 5 gegen 5. Über 50 heißt: Das Team schießt öfter als der Gegner.' },
  { id: 'xg5', label: 'Anteil erwarteter Tore', group: 'Spiel bei 5 gegen 5', format: 'p', value: share('xgf5', 'xga5'), info: XG },
  { id: 'g5', label: 'Anteil der Tore', group: 'Spiel bei 5 gegen 5', format: 'p', value: share('gf5', 'ga5') },
  { id: 'pdo', label: 'PDO', group: 'Spiel bei 5 gegen 5', format: 'e', info: 'Schussquote plus Fangquote. Um 100 ist normal, deutlich darüber oder darunter gleicht sich meist wieder an.', value: (v) => (v.sf5 > 0 && v.sa5 > 0 ? 100 * (v.gf5 / v.sf5 + 1 - v.ga5 / v.sa5) : null) },
  { id: 'pp', label: 'Überzahlquote', group: 'Über- und Unterzahl', format: 'p', value: (v) => div(v.ppg, v.ppn, 100) },
  { id: 'pk', label: 'Unterzahlquote', group: 'Über- und Unterzahl', format: 'p', value: (v) => div(v.pkn - v.ppga, v.pkn, 100) },
  { id: 'ppn', label: 'Überzahlspiele pro Spiel', group: 'Über- und Unterzahl', format: 'd', value: g('ppn') },
  { id: 'shg', label: 'Tore in Unterzahl', group: 'Über- und Unterzahl', format: 'n', value: (v) => v.shg },
  { id: 'pim', label: 'Strafminuten pro Spiel', group: 'Über- und Unterzahl', format: 'e', low: true, value: g('pim') },
  { id: 'fo', label: 'Bullyquote', group: 'Spielverlauf', format: 'p', value: share('fow', 'fol') },
  { id: 'first', label: 'Erstes Tor', group: 'Spielverlauf', format: 'p', value: (v) => div(v.first, v.gp, 100) },
  { id: 'firstw', label: 'Siege nach 1:0', group: 'Spielverlauf', format: 'p', value: (v) => div(v.firstw, v.first, 100) },
  { id: 'd1', label: 'Tordifferenz im 1. Drittel', group: 'Spielverlauf', format: 's', value: (v) => (v.gp ? v.gf1 - v.ga1 : null) },
  { id: 'd2', label: 'Tordifferenz im 2. Drittel', group: 'Spielverlauf', format: 's', value: (v) => (v.gp ? v.gf2 - v.ga2 : null) },
  { id: 'd3', label: 'Tordifferenz im 3. Drittel', group: 'Spielverlauf', format: 's', value: (v) => (v.gp ? v.gf3 - v.ga3 : null) },
];
export const SCORER: Metric[] = [
  { id: 'g', label: 'Tore', group: 'Tore', format: 'n', value: (v) => v.g },
  { id: 'games', label: 'Spiele mit Tor', group: 'Tore', format: 'n', value: (v) => v.games },
  { id: 'multi', label: 'Mehrfach getroffen', group: 'Tore', format: 'n', value: (v) => v.multi },
  { id: 'share', label: 'Anteil an den Toren des Teams', group: 'Tore', format: 'p', value: (v) => div(v.g, v.team, 100) },
  { id: 'pen', label: 'Elfmetertore', group: 'Tore', format: 'n', value: (v) => v.pen },
  { id: 'open', label: 'Führungstreffer', group: 'Tore', format: 'n', value: (v) => v.open },
  { id: 'late', label: 'Ab der 76. Minute', group: 'Tore', format: 'n', value: (v) => v.late },
];
/* Im Handball fallen rund 30 Tore je Team: „Zu null“ gibt es nicht, drei Tore Vorsprung sind normal. */
const HANDBALL = RESULTS.filter((m) => !['clean', 'blank', 'big'].includes(m.id));
const quarter = (i: number): Metric => ({ id: `q${i}`, label: `Abstand im ${i}. Viertel`, group: 'Spielverlauf', format: 's', value: (v) => div(v[`q${i}`], v.split) });
const BASKETBALL: Metric[] = [
  { id: 'win', label: 'Siegquote', group: 'Ergebnisse', format: 'p', value: quota('wins') },
  { id: 'gf', label: 'Punkte pro Spiel', group: 'Ergebnisse', format: 'e', value: perGame('gf') },
  { id: 'ga', label: 'Gegenpunkte pro Spiel', group: 'Ergebnisse', format: 'e', low: true, value: perGame('ga') },
  { id: 'margin', label: 'Abstand pro Spiel', group: 'Ergebnisse', format: 's', value: (v) => div(v.gf - v.ga, v.m) },
  { id: 'big', label: 'Siege mit 15 Punkten oder mehr', group: 'Ergebnisse', format: 'n', value: (v) => v.big },
  { id: 'close', label: 'Enge Spiele gewonnen', group: 'Ergebnisse', format: 'p', value: quota('closew', 'close'), info: 'Spiele mit höchstens fünf Punkten Unterschied.' },
  { id: 'rest', label: 'Restprogramm', group: 'Ergebnisse', format: 'p', low: true, value: (v) => (v.rest == null ? null : v.rest * 50), info: 'Siegquote der Gegner, die noch kommen. Je niedriger, desto leichter.' },
  ...[1, 2, 3, 4].map(quarter),
  { id: 'halfled', label: 'Siege nach Führung zur Pause', group: 'Spielverlauf', format: 'p', value: quota('halfledw', 'halfled') },
  { id: 'halfbehind', label: 'Siege nach Rückstand zur Pause', group: 'Spielverlauf', format: 'p', value: quota('halfbehindw', 'halfbehind') },
];
const LABELS: Record<string, string> = { big: 'Siege mit 17 Punkten oder mehr', close: 'Enge Spiele gewonnen' };
const AMERICAN = BASKETBALL.map((m) => ({ ...m, label: LABELS[m.id] ?? m.label, info: m.id === 'close' ? 'Spiele mit höchstens acht Punkten Unterschied, also einem Ballbesitz.' : m.info }));
export const teamMetrics = (sport: Sport) => (sport === 'american' ? AMERICAN : sport === 'basketball' ? BASKETBALL : sport === 'handball' ? HANDBALL : [...RESULTS, ...(sport === 'hockey' ? HOCKEY : FOOTBALL)]);

const de = (n: number, d: number) => n.toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
export function show(m: Metric, n: number | null): string {
  if (n == null || !Number.isFinite(n)) return '–';
  switch (m.format) {
    case 'n': return de(n, 0);
    case 'd': return de(n, 2);
    case 'e': return de(n, 1);
    case 'p': return `${de(n, 1)} %`;
    case 't': { const s = Math.round(n); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
    case 's': {
      const d = Math.abs(n - Math.round(n)) < 1e-9 ? 0 : 1;
      const r = Number(n.toFixed(d));
      return r > 0 ? `+${de(r, d)}` : r < 0 ? `−${de(-r, d)}` : de(0, d);
    }
  }
}

export interface Entity { id: string; name: string; team: string; pos?: 'G' | 'D' | 'F'; values: Values }
export interface Ranked { entity: Entity; value: number; rank: number }

/** Rangliste, beste zuerst. Gleiche Werte teilen sich den Platz. */
export function ranking(list: Entity[], m: Metric): Ranked[] {
  const most = Math.max(0, ...list.map((e) => e.values.gp ?? 0));
  const rows = list
    .filter((e) => !m.rate || (e.values.gp ?? 0) >= most * 0.25)
    .map((entity) => ({ entity, value: m.value(entity.values) }))
    .filter((r): r is { entity: Entity; value: number } => r.value != null && Number.isFinite(r.value))
    .sort((a, b) => (m.low ? a.value - b.value : b.value - a.value) || a.entity.name.localeCompare(b.entity.name, 'de'));
  let rank = 0;
  return rows.map((r, i) => {
    if (!i || Math.abs(rows[i - 1].value - r.value) > 1e-9) rank = i + 1;
    return { ...r, rank };
  });
}
