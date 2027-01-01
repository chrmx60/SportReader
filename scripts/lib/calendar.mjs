/** Kalender eines Vereins zum Abonnieren (iCalendar, RFC 5545). */
import { roundOf } from '../../src/lib/cup.ts';
import { MINUTES } from '../../src/lib/sports.ts';

const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
const stamp = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
const date = (t) => day.format(new Date(t)).replaceAll('-', '');
const nextDay = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6) + 1)).toISOString().slice(0, 10).replaceAll('-', '');
const text = (s) => s.replace(/[\\,;]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Zeilen dürfen höchstens 75 Byte lang sein, Fortsetzungen beginnen mit einem Leerzeichen. */
function fold(line) {
  const out = [];
  let part = '';
  for (const c of line) {
    if (Buffer.byteLength(part + c) > 74) { out.push(part); part = ''; }
    part += c;
  }
  return [...out, part].join('\r\n ');
}

/**
 * Spiele ohne feste Anstoßzeit und verlegte Spiele ohne neuen Termin stehen als ganztägiger Eintrag da.
 * Die Kennung eines Spiels bleibt gleich, deshalb verschiebt sich bei einer Verlegung derselbe Eintrag.
 * Der Inhalt hängt nur vom Spielplan ab: Ohne Änderung bleibt die Datei Byte für Byte gleich.
 */
export function calendar(leagues, team) {
  const short = new Map(leagues.flatMap((l) => l.teams).map((t) => [t.slug, t.short]));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SportReader//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `NAME:${text(team.name)}`, `X-WR-CALNAME:${text(team.name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  const games = leagues.flatMap((league) => league.matches.filter((m) => m.home === team.slug || m.away === team.slug).map((m) => ({ m, league }))).sort((a, b) => a.m.utc.localeCompare(b.m.utc));
  for (const { m, league } of games) {
    const moved = m.status === 'postponed';
    const begin = Date.parse(m.utc);
    const from = date(begin);
    const end = begin + MINUTES[league.sport] * 6e4;
    lines.push('BEGIN:VEVENT', `UID:${m.id}@sportreader`, `DTSTAMP:${league.season}0701T000000Z`,
      ...(moved || m.tentative
        ? [`DTSTART;VALUE=DATE:${from}`, `DTEND;VALUE=DATE:${nextDay(from)}`, 'TRANSP:TRANSPARENT']
        : [`DTSTART:${stamp(begin)}`, `DTEND:${stamp(end)}`]),
      `SUMMARY:${text(`${moved ? 'Verlegt: ' : ''}${short.get(m.home)} – ${short.get(m.away)}${!moved && m.tentative ? ' (Uhrzeit offen)' : ''}`)}`,
      `DESCRIPTION:${text([league.name, m.roundName].filter(Boolean).join(', ') + (moved ? '\nNeuer Termin steht noch nicht fest.' : m.tentative ? '\nDer genaue Termin steht noch nicht fest.' : ''))}`,
      ...(m.venue && !moved ? [`LOCATION:${text(m.venue)}`] : []), 'END:VEVENT');
  }
  return `${[...lines, 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

/** Kalender einer Sportart ohne Vereine: jede Session ein Eintrag, Trainings nicht. Termine ohne Uhrzeit stehen ganztägig da. */
export function seriesCalendar(cfg, events) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SportReader//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `NAME:${text(cfg.name)}`, `X-WR-CALNAME:${text(cfg.name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  // Bei einer Tour mit 60 Turnieren stehen nur die großen im Abo.
  const some = events.some((e) => e.big);
  const whole = (x) => [`DTSTART;VALUE=DATE:${date(Date.parse(x.start))}`, `DTEND;VALUE=DATE:${nextDay(date(Date.parse(x.end)))}`, 'TRANSP:TRANSPARENT'];
  for (const e of events) {
    if (e.cancelled || e.minor || (some && !e.big)) continue;
    const add = (id, name, when) => lines.push('BEGIN:VEVENT', `UID:${cfg.key}-${e.id}${id}@sportreader`, `DTSTAMP:${e.season}0101T000000Z`, ...when,
      `SUMMARY:${text(name)}`, `DESCRIPTION:${text(cfg.name)}`, ...(e.place ? [`LOCATION:${text(e.place)}`] : []), 'END:VEVENT');
    const list = (e.sessions ?? []).filter((s) => !s.minor);
    for (const s of list) add(`-${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`, `${e.name}: ${s.name}`, s.allDay ? whole(s) : [`DTSTART:${stamp(Date.parse(s.start))}`, `DTEND:${stamp(Date.parse(s.end))}`]);
    if (!list.length) add('', e.what ? `${e.name}: ${e.what}` : e.name, whole(e));
  }
  return `${[...lines, 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}

const LATE = /^(Achtelfinale|Viertelfinale|Halbfinale|Finale|Spiel um Platz 3)$/;
/** Spiele eines Turniers im Kalender: alle des eigenen Teams und alle ab dem Achtelfinale. So wird das Abo nicht zugeschüttet. */
export function cupCalendar(cfg, cup) {
  const team = new Map(cup.teams.map((t) => [t.slug, t]));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SportReader//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `NAME:${text(cfg.name)}`, `X-WR-CALNAME:${text(cfg.name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  const add = (id, name, when, place) => lines.push('BEGIN:VEVENT', `UID:${id}@sportreader`, `DTSTAMP:${cup.season}0101T000000Z`, ...when,
    `SUMMARY:${text(name)}`, ...(place ? [`LOCATION:${text(place)}`] : []), 'END:VEVENT');
  const whole = (from, to) => [`DTSTART;VALUE=DATE:${from}`, `DTEND;VALUE=DATE:${nextDay(to)}`, 'TRANSP:TRANSPARENT'];
  for (const m of cup.matches) {
    const own = cup.own && [m.home, m.away].includes(cup.own);
    if (!own && !LATE.test(roundOf(m))) continue;
    const begin = Date.parse(m.utc), names = [m.home, m.away].map((s) => team.get(s));
    const round = `${cfg.short}, ${m.roundName}`;
    // Der Kalender nennt beim Verschieben denselben Eintrag, auch wenn die Teams erst später feststehen.
    add(m.id, names.some((t) => t && !t.open) ? `${names.map((t) => t?.short ?? 'Offen').join(' – ')} (${round})` : round,
      m.tentative || m.status === 'postponed' ? whole(date(begin), date(begin)) : [`DTSTART:${stamp(begin)}`, `DTEND:${stamp(begin + MINUTES[cup.sport] * 6e4)}`], m.venue);
  }
  if (!cup.matches.length && cup.start) add(cfg.key, cfg.name, whole(cup.start.replaceAll('-', ''), cup.end.replaceAll('-', '')), cup.place);
  return `${[...lines, 'END:VCALENDAR'].map(fold).join('\r\n')}\r\n`;
}
