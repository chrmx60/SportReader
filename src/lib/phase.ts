import type { Match, Side } from './types';

export interface Now {
  /** „2. Drittel, 26. Min.“, „1. Pause“. Leer, solange das Spiel noch nicht angepfiffen ist. */
  text: string;
  /** letzte bekannte Spielsekunde */
  clock: number;
  over: boolean;
  /** Drittelpause: wann es ungefähr weitergeht oder was folgt */
  pause: { until: string | null; next: string | null } | null;
  /** Team in Überzahl */
  up: Side | null;
  /** Team, das den Torhüter herausgenommen hat */
  empty: Side | null;
  score: [number, number];
  decided: Match['decided'];
}

/** Wer gerade mehr Spieler auf dem Eis hat, null bei Gleichstand. */
export function powerplay(penalties: { side: Side; from: number; to: number }[], clock: number): Side | null {
  const out = (s: Side) => penalties.filter((p) => p.side === s && p.from <= clock && clock < p.to).length;
  const diff = out('away') - out('home');
  return diff > 0 ? 'home' : diff < 0 ? 'away' : null;
}

/* So lange dauert eine Drittelpause. Gemessen an 67 Pausen: vom letzten Schuss bis zum Anpfiff nie unter 18:05, meist 18:10 bis 19:30. */
const BREAK = 18 * 60 + 20;

/** Spielabschnitt und Minute. Die Quelle hat keine laufende Uhr, es zählt die letzte Aktion. */
export function phase(events: Record<string, any[]>, header: any, shots: { time: number; real_date?: string }[]): Now {
  const all = Object.values(events).flat();
  const marks = all.filter((e) => e.type === 'periodStart' || e.type === 'periodEnd');
  const n = marks.filter((e) => e.type === 'periodStart').length;
  const paused = marks.at(-1)?.type === 'periodEnd';
  const over = /^Ende/.test(header.actualTimeName ?? '');
  const goals = all.filter((e) => e.type === 'goal' && e.data.balance !== 'GWS');
  const home = goals.filter((g) => g.data.team === 'home').length;
  const final = header.results?.score?.final;
  const score: [number, number] = over && final ? [final.score_home, final.score_guest] : [home, goals.length - home];
  const clock = Math.max(0, ...all.map((e) => e.time ?? 0), ...shots.map((s) => s.time).filter((t) => t < 3900));
  const minute = Math.max((n - 1) * 20 + 1, Math.ceil(clock / 60));
  const text = over ? 'Beendet' : !n ? ''
    : all.some((e) => e.type === 'shootout') ? 'Penaltyschießen'
    : paused ? (n < 3 ? `${n}. Pause` : n === 3 && score[0] !== score[1] ? 'Beendet' : score[0] === score[1] ? 'Pause' : 'Beendet')
    : n > 3 ? `Verlängerung, ${minute}. Min.` : `${n}. Drittel, ${Math.min(n * 20, minute)}. Min.`;
  const last = shots.filter((s) => s.real_date && s.time <= n * 1200).sort((a, b) => a.time - b.time).at(-1);
  const pause = !paused || over || !/Pause/.test(text) ? null
    : n >= 3 ? { until: null, next: n === 3 ? 'Verlängerung folgt' : 'Penaltyschießen folgt' }
    : { until: last ? new Date(Date.parse(`${last.real_date!.replace(' ', 'T')}Z`) + (n * 1200 - last.time + BREAK) * 1000).toISOString() : null, next: null };
  const penalties = all.filter((e) => e.type === 'penalty' && [120, 300].includes(e.data.duration))
    .map(({ data: d }) => ({ side: (d.team === 'home' ? 'home' : 'away') as Side, from: d.time.from.scoreboardTime, to: d.time.to.scoreboardTime }));
  const up = over || paused ? null : powerplay(penalties, clock);
  const pulled = (['home', 'away'] as const).find((s) => all.filter((e) => e.type === 'goalkeeperChange' && (e.data.team === 'home' ? 'home' : 'away') === s).at(-1)?.data.player === null);
  const empty = over || paused ? null : pulled ?? null;
  return { text, clock, over, pause, up, empty, score, decided: header.results?.shooting ? 'SO' : header.results?.extra_time ? 'OT' : null };
}
