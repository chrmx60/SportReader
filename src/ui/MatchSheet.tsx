import type { League, Match } from '../lib/types';
import { day, time } from '../lib/format';
import { MatchRow, Scoreboard, Sheet } from './parts';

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
  const a = Object.assign(document.createElement('a'), { href: url, download: 'spiel.ics' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10e3);
}

export function MatchSheet({ match, league, onClose }: { match: Match; league: League; onClose: () => void }) {
  // Aktuellen Stand aus der Liga nehmen, damit Tore während des Spiels erscheinen.
  const m = league.matches.find((x) => x.id === match.id) ?? match;
  const short = (s: string) => league.teams.find((t) => t.slug === s)?.short;
  const other = league.matches.filter((x) => x.id !== m.id && x.status === 'final' && [x.home, x.away].includes(m.home) && [x.home, x.away].includes(m.away));
  const facts: [string, string][] = [
    ['Wettbewerb', league.name],
    ...(m.roundName ? [['Runde', m.roundName] as [string, string]] : []),
    ['Anstoß', `${day(m.utc, true)}, ${m.tentative ? 'Uhrzeit offen' : time(m.utc)}`],
    ...(m.venue ? [['Ort', m.venue] as [string, string]] : []),
  ];
  if (league.sport === 'hockey') facts.find((f) => f[0] === 'Anstoß')![0] = 'Spielbeginn';
  return (
    <Sheet title="Spiel" onClose={onClose}>
      <div class="group"><Scoreboard match={m} league={league} /></div>
      {m.goals.length > 0 && (
        <section>
          <h3>Tore</h3>
          <ol class="group goals-list">
            {m.goals.map((g, i) => (
              <li key={i} class="row">
                <span class="minute">{g.minute ? `${g.minute}′` : ''}</span>
                <span class="who">
                  {g.name ?? 'Torschütze unbekannt'}
                  <small>{[g.side && short(m[g.side]), g.note].filter(Boolean).join(', ')}</small>
                </span>
                <span class="num">{g.hs}:{g.as}</span>
              </li>
            ))}
          </ol>
          {m.status === 'final' && m.goals.length < m.hs! + m.as! - (m.decided === 'SO' ? 1 : 0) && <p class="note">Die Quelle hat nicht alle Tore erfasst.</p>}
        </section>
      )}
      <section>
        <h3>Details</h3>
        <dl class="group facts">{facts.map(([k, v]) => <div key={k} class="row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {m.tentative && <p class="note">Der Spieltag ist noch nicht genau angesetzt. Auch der Tag kann sich um ein bis zwei Tage verschieben.</p>}
      </section>
      {m.status === 'scheduled' && !m.tentative && (
        <div class="group"><button type="button" class="row action" onClick={() => saveToCalendar(m, league)}>In Kalender sichern</button></div>
      )}
      {other.length > 0 && (
        <section>
          <h3>Direkter Vergleich in dieser Saison</h3>
          <div class="group">{other.map((x) => <MatchRow key={x.id} match={x} league={league} />)}</div>
        </section>
      )}
    </Sheet>
  );
}
