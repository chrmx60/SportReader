import type { League, Match } from './types';
import { MINUTES } from './sports';

export function saveToCalendar(m: Match, league: League) {
  const name = (s: string) => league.teams.find((t) => t.slug === s)!.name;
  const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
  const begin = Date.parse(m.utc);
  const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SportReader//DE', 'BEGIN:VEVENT',
    `UID:${m.id}@sportreader`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(begin)}`,
    `DTEND:${stamp(begin + MINUTES[league.sport] * 6e4)}`,
    `SUMMARY:${esc(`${name(m.home)} – ${name(m.away)}`)}`, `DESCRIPTION:${esc(`${league.name}, ${m.roundName ?? ''}`)}`,
    ...(m.venue ? [`LOCATION:${esc(m.venue)}`] : []), 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  Object.assign(document.createElement('a'), { href: url, download: 'spiel.ics' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10e3);
}
