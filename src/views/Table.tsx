import { useState } from 'preact/hooks';
import { standings, type Scope } from '../lib/table';
import { signed } from '../lib/format';
import { stagesOf } from '../lib/cup';
import { gameUrl, teamUrl } from '../router';
import { teamOf, useStore } from '../store';
import { Info, Logo, Menu, Segments } from '../ui/parts';
import { Stages } from './cup/Stages';
import { Forecast } from './Forecast';
import type { ViewProps } from './Team';

/** Der zuletzt gewählte Wettbewerb je Verein, damit „Zurück“ wieder dort landet. */
const chosen = new Map<string, string>();

export function Table({ slug, league, leagues }: ViewProps) {
  const [key, setKey] = useState(chosen.get(slug) ?? league.key);
  const shown = leagues.find((l) => l.key === key) ?? league;
  return (
    <>
      {leagues.length > 1 && (
        <div class="competition"><Menu label="Wettbewerb" value={shown.key} onChange={(k) => { chosen.set(slug, k); setKey(k); }} options={leagues.map((l) => ({ value: l.key, label: l.name }))} /></div>
      )}
      <Competition key={shown.key} slug={slug} league={shown} />
    </>
  );
}

type Props = Pick<ViewProps, 'slug' | 'league'>;
type View = 'now' | 'end' | 'knockout';
function Competition(props: Props) {
  const { league } = props;
  const knockout = league.cup && stagesOf(league).length > 0;
  if (knockout && !league.matches.some((m) => /spieltag/i.test(m.roundName ?? ''))) return <Bracket {...props} />;
  const options: { value: View; label: string }[] = [{ value: 'now', label: league.cup ? 'Ligaphase' : 'Aktuell' }];
  if (league.forecast) options.push({ value: 'end', label: 'Prognose' });
  if (knockout) options.push({ value: 'knockout', label: 'K.-o.-Runde' });
  const [view, setView] = useState<View>(knockout ? 'knockout' : 'now');
  if (options.length === 1) return <Standings {...props} />;
  return (
    <>
      <Segments label="Tabelle" value={view} onChange={setView} options={options} />
      {view === 'end' ? <Forecast {...props} /> : <div class="below-segments">{view === 'now' ? <Standings {...props} />
        : <Bracket {...props} />}</div>}
    </>
  );
}

/** Ein Spiel öffnet sich beim eigenen Verein, sonst beim ersten, den die App kennt. */
export function Bracket({ slug, league }: Props) {
  const s = useStore();
  const known = (x: string) => !!teamOf(s, x);
  return <Stages id={league.key} play={league} own={slug} teamHref={(x) => (known(x) ? teamUrl(x) : undefined)}
    href={(m) => gameUrl([m.home, m.away].includes(slug) ? slug : known(m.home) ? m.home : m.away, m.id)} />;
}

/** Ohne `slug` ist es die Seite der Liga, dann sind alle Favoriten markiert. */
export function Standings({ slug, league }: Props) {
  const { followed } = useStore();
  const [scope, setScope] = useState<Scope>('all');
  const rows = standings(league, scope);
  const team = (x: string) => league.teams.find((t) => t.slug === x)!;
  const zoneEnd = (rank: number) => scope === 'all' && rank < rows.length && league.zones.some((z) => z.to === rank);
  let start = 1;
  const legend = league.zones.flatMap((z) => { const range = start === z.to ? `${z.to}` : `${start}–${z.to}`; start = z.to + 1; return z.label ? [[range, z.label]] : []; });
  const games = league.sport === 'basketball'; // dort zählen Siege und Niederlagen, nicht Punkte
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
        <thead><tr><th scope="col"><span class="sr">Platz</span></th><th scope="col"><span class="sr">Verein</span></th>{games ? <><th scope="col"><abbr title="Siege">S</abbr></th><th scope="col"><abbr title="Niederlagen">N</abbr></th><th scope="col"><abbr title="Korbdifferenz">Diff</abbr></th></>
          : <><th scope="col"><abbr title="Spiele">Sp</abbr></th><th scope="col"><abbr title="Tordifferenz">Diff</abbr></th><th scope="col"><abbr title="Punkte">Pkt</abbr></th></>}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.slug} class={`${(slug ? r.slug === slug : followed.includes(r.slug)) ? 'own' : ''}${zoneEnd(r.rank) ? ' zone' : ''}`}>
              <td class="rank">{r.rank}</td>
              <th scope="row"><a class="club" href={teamUrl(r.slug)}><Logo team={team(r.slug)} size={28} /><span class="name">{team(r.slug).short}{r.adjustment ? '*' : ''}</span></a></th>
              {games ? <><td class="points">{r.won}</td><td>{r.lost}</td><td>{signed(r.diff)}</td></> : <><td>{r.played}</td><td>{signed(r.diff)}</td><td class="points">{r.points}</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
