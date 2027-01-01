import type { League, Match } from '../lib/types';
import { Duel, MatchRow, Sheet } from './parts';

function saveToCalendar(m: Match, league: League) {
  const name = (s: string) => league.teams.find((t) => t.slug === s)!.name;
  const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
  const begin = Date.parse(m.utc);
  const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SportReader//DE', 'BEGIN:VEVENT',
    `UID:${m.id}@sportreader`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(begin)}`,
    `DTEND:${stamp(begin + (league.sport === 'hockey' ? 150 : 110) * 6e4)}`,
    `SUMMARY:${esc(`${name(m.home)} – ${name(m.away)}`)}`, `DESCRIPTION:${esc(`${league.name}, ${m.roundName ?? ''}`)}`,
    ...(m.venue ? [`LOCATION:${esc(m.venue)}`] : []), 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  Object.assign(document.createElement('a'), { href: url, download: 'spiel.ics' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10e3);
}

export function MatchSheet({ match, league, own, onClose }: { match: Match; league: League; own: string; onClose: () => void }) {
  // Aktuellen Stand aus der Liga nehmen, damit Tore während des Spiels erscheinen.
  const m = league.matches.find((x) => x.id === match.id) ?? match;
  const other = league.matches.filter((x) => x.id !== m.id && x.status === 'final' && [x.home, x.away].includes(m.home) && [x.home, x.away].includes(m.away));
  return (
    <Sheet title={m.roundName ?? league.name} onClose={onClose}>
      <div class="duel-box"><Duel match={m} league={league} />{m.venue && <p>{m.venue}</p>}</div>
      {m.goals.length > 0 && (
        <ol class="goals-list">
          {m.goals.map((g, i) => (
            <li key={i} class={g.side ?? ''}>
              <span class="minute">{g.minute ? `${g.minute}′` : ''}</span>
              <span class="who">{g.name ?? 'Unbekannt'}{g.note && <small> {g.note}</small>}</span>
              <span class="score">{g.hs}:{g.as}</span>
            </li>
          ))}
        </ol>
      )}
      {m.status === 'scheduled' && !m.tentative && <button type="button" class="big-button" onClick={() => saveToCalendar(m, league)}>In Kalender sichern</button>}
      {other.length > 0 && (
        <section><h3>Diese Saison</h3><div class="list">{other.map((x) => <MatchRow key={x.id} match={x} league={league} own={own} />)}</div></section>
      )}
    </Sheet>
  );
}
