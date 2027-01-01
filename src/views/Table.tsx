import { useState } from 'preact/hooks';
import { standings, type Scope } from '../lib/table';
import { signed } from '../lib/format';
import { teamUrl } from '../router';
import { Info, Logo, Menu, Segments } from '../ui/parts';
import { Forecast } from './Forecast';
import type { ViewProps } from './Team';

export function Table(props: ViewProps) {
  const [view, setView] = useState<'now' | 'end'>('now');
  if (!props.league.forecast) return <Standings {...props} />;
  return (
    <>
      <Segments label="Tabelle" value={view} onChange={setView} options={[{ value: 'now', label: 'Aktuell' }, { value: 'end', label: 'Prognose' }]} />
      {view === 'now' ? <div class="below-segments"><Standings {...props} /></div> : <Forecast {...props} />}
    </>
  );
}

function Standings({ slug, league }: ViewProps) {
  const [scope, setScope] = useState<Scope>('all');
  const rows = standings(league, scope);
  const team = (x: string) => league.teams.find((t) => t.slug === x)!;
  const zoneEnd = (rank: number) => scope === 'all' && rank < rows.length && league.zones.some((z) => z.to === rank);
  let start = 1;
  const legend = league.zones.flatMap((z) => { const range = start === z.to ? `${z.to}` : `${start}–${z.to}`; start = z.to + 1; return z.label ? [[range, z.label]] : []; });
  const cut = rows.filter((r) => r.adjustment);
  return (
    <>
      <div class="toolbar">
        <Menu label="Ansicht" value={scope} onChange={setScope} options={[{ value: 'all', label: 'Gesamt' }, { value: 'home', label: 'Heim' }, { value: 'away', label: 'Auswärts' }]} />
        {scope === 'all' && (legend.length > 0 || cut.length > 0) && (
          <Info title={league.name}>
            {legend.length > 0 && <dl class="legend">{legend.map(([r, l]) => <div key={r}><dt>{r}</dt><dd>{l}</dd></div>)}</dl>}
            {cut.map((r) => <p key={r.slug}>{team(r.slug).name}: {Math.abs(r.adjustment)} {Math.abs(r.adjustment) === 1 ? 'Punkt' : 'Punkte'} Abzug</p>)}
          </Info>
        )}
      </div>
      <table class="standings">
        <thead><tr><th scope="col"><span class="sr">Platz</span></th><th scope="col"><span class="sr">Verein</span></th><th scope="col"><abbr title="Spiele">Sp</abbr></th><th scope="col"><abbr title="Tordifferenz">Diff</abbr></th><th scope="col"><abbr title="Punkte">Pkt</abbr></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.slug} class={`${r.slug === slug ? 'own' : ''}${zoneEnd(r.rank) ? ' zone' : ''}`}>
              <td class="rank">{r.rank}</td>
              <th scope="row"><a class="club" href={teamUrl(r.slug)}><Logo team={team(r.slug)} size={28} /><span class="name">{team(r.slug).short}{r.adjustment ? '*' : ''}</span></a></th>
              <td>{r.played}</td><td>{signed(r.diff)}</td><td class="points">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
