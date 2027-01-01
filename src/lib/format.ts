import type { Match } from './types';

const TZ = 'Europe/Berlin';
const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { timeZone: TZ, ...o });
const dayKey = f({ year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = f({ hour: '2-digit', minute: '2-digit' });
const wd = f({ weekday: 'short' });
const wdLong = f({ weekday: 'long' });
const dm = f({ day: 'numeric', month: 'short' });
const dmLong = f({ day: 'numeric', month: 'long' });
const my = f({ month: 'long', year: 'numeric' });

export const time = (iso: string) => clock.format(new Date(iso));
export const month = (iso: string) => my.format(new Date(iso));
export const weekday = (iso: string) => wd.format(new Date(iso)).replace('.', '');
export const dayMonth = (iso: string) => dm.format(new Date(iso));
export const num = (n: number, digits = 2) => n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

const full = f({ day: 'numeric', month: 'long', year: 'numeric' });
export const fullDate = (iso: string) => full.format(new Date(iso));

/** Heute, Morgen, Gestern, sonst Wochentag und Datum. */
export function day(iso: string, long = false, now = new Date()): string {
  const d = new Date(iso);
  const k = dayKey.format(d);
  for (const [offset, word] of [[0, 'Heute'], [1, 'Morgen'], [-1, 'Gestern']] as const)
    if (k === dayKey.format(new Date(now.getTime() + offset * 864e5))) return word;
  return long ? `${wdLong.format(d)}, ${dmLong.format(d)}` : `${wd.format(d)}. ${dm.format(d)}`.replace('..', '.');
}

/** Zeitraum in Tagen: 12. bis 14. März, 29. Apr. bis 2. Mai */
export function span(start: string, end: string): string {
  const [a, b] = [dayMonth(start), dayMonth(end)];
  if (a === b) return day(start);
  return a.split(' ')[1] === b.split(' ')[1] ? `${a.split(' ')[0]} bis ${b}` : `${a} bis ${b}`;
}

export function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 6e4));
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  if (min < 60 * 12) return `vor ${Math.round(min / 60)} Std.`;
  return `${day(iso)}, ${time(iso)}`;
}

export const suffix = (m: Match) => (m.decided === 'OT' ? 'n. V.' : m.decided === 'SO' ? 'n. P.' : '');

/** Nachname, samt von, van und Del. Ein geteilter Sieg enthält nur geschützte Leerzeichen und bleibt ganz. */
export const surname = (name: string) => /(?:(?<= )(?:\p{Ll}+|Del|Di|De|Van|Von|Le|La) )*[^ ]+$/u.exec(name)?.[0] ?? name;
