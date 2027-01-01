import { useState } from 'preact/hooks';
import { standings, type Scope } from '../lib/table';
import { signed } from '../lib/format';
import { leagueOf, useStore } from '../store';
import { Mark, Segments } from '../ui/parts';

export function Table() {
  const s = useStore();
  const league = leagueOf(s, s.active);
  const [scope, setScope] = useState<Scope>('all');
  if (!league) return null;
  const rows = standings(league, scope);
  const hockey = league.sport === 'hockey';
  const team = (slug: string) => league.teams.find((t) => t.slug === slug)!;
  const zoneEnd = (rank: number) => scope === 'all' && rank < rows.length && league.zones.some((z) => z.to === rank);
  let start = 1;
  const legend = league.zones.map((z) => { const range = start === z.to ? `${z.to}` : `${start}–${z.to}`; start = z.to + 1; return z.label ? `Platz ${range}: ${z.label}` : null; }).filter(Boolean);
  const cut = rows.filter((r) => r.adjustment);
  return (
    <>
      <div class="toolbar"><h2>{league.name}</h2>
        <Segments label="Ansicht" value={scope} onChange={setScope} options={[{ value: 'all', label: 'Gesamt' }, { value: 'home', label: 'Heim' }, { value: 'away', label: 'Auswärts' }]} />
      </div>
      <table class="standings">
        <thead>
          <tr>
            <th scope="col"><span class="sr">Platz</span></th>
            <th scope="col" class="left">Verein</th>
            <th scope="col"><abbr title="Spiele">Sp</abbr></th>
            <th scope="col" class="wide"><abbr title="Siege">S</abbr></th>
            {hockey ? <th scope="col" class="wide"><abbr title="Siege nach Verlängerung oder Penaltyschießen">SV</abbr></th> : <th scope="col" class="wide"><abbr title="Unentschieden">U</abbr></th>}
            {hockey && <th scope="col" class="wide"><abbr title="Niederlagen nach Verlängerung oder Penaltyschießen">NV</abbr></th>}
            <th scope="col" class="wide"><abbr title="Niederlagen">N</abbr></th>
            <th scope="col" class="wide">Tore</th>
            <th scope="col"><abbr title="Tordifferenz">Diff</abbr></th>
            <th scope="col"><abbr title="Punkte">Pkt</abbr></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.slug} class={`${s.followed.includes(r.slug) ? 'own' : ''}${zoneEnd(r.rank) ? ' zone' : ''}`}>
              <td class="rank">{r.rank}</td>
              <th scope="row" class="left"><span class="club"><Mark team={team(r.slug)} /><span class="name short">{team(r.slug).short}{r.adjustment ? '*' : ''}</span><span class="name full">{team(r.slug).name}{r.adjustment ? '*' : ''}</span></span></th>
              <td>{r.played}</td>
              <td class="wide">{r.won}</td>
              <td class="wide">{hockey ? r.wonOT : r.drawn}</td>
              {hockey && <td class="wide">{r.lostOT}</td>}
              <td class="wide">{r.lost}</td>
              <td class="wide">{r.gf}:{r.ga}</td>
              <td>{signed(r.diff)}</td>
              <td class="points">{r.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div class="footnotes">
        {scope === 'all' && cut.map((r) => <p key={r.slug}>* {team(r.slug).name}: {Math.abs(r.adjustment)} {Math.abs(r.adjustment) === 1 ? 'Punkt' : 'Punkte'} Abzug</p>)}
        {scope === 'all' && legend.map((l) => <p key={l}>{l}</p>)}
      </div>
    </>
  );
}
