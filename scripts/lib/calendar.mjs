/** Kalender eines Vereins zum Abonnieren (iCalendar, RFC 5545). */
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
export function calendar(league, team) {
  const short = new Map(league.teams.map((t) => [t.slug, t.short]));
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SportReader//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `NAME:${text(team.name)}`, `X-WR-CALNAME:${text(team.name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  for (const m of league.matches) {
    if (m.home !== team.slug && m.away !== team.slug) continue;
    const moved = m.status === 'postponed';
    const begin = Date.parse(m.utc);
    const from = date(begin);
    const end = begin + (league.sport === 'hockey' ? 150 : 110) * 6e4;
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
