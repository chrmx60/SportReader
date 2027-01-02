import { useState } from 'preact/hooks';
import { conferenceOf, divisions, isDivided, race, type Section } from '../lib/divisions';
import { counts, hasLive, ifOver, isRegular, playing, standings, type Scope } from '../lib/table';
import type { League } from '../lib/types';
import { signed } from '../lib/format';
import { hasTree } from '../lib/cup';
import { gameUrl, teamUrl } from '../router';
import { teamOf, useStore } from '../store';
import { Info, Logo, Menu, Playing, Segments } from '../ui/parts';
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
export function Competition(props: Props) {
  const { league } = props;
  const knockout = hasTree(league);
  if (league.cup && knockout && !league.matches.some((m) => isRegular(m))) return <Bracket {...props} />;
  const options: { value: View; label: string }[] = [{ value: 'now', label: league.cup ? 'Ligaphase' : 'Aktuell' }];
  if (league.forecast) options.push({ value: 'end', label: 'Prognose' });
  if (knockout) options.push({ value: 'knockout', label: league.cup ? 'K.-o.-Runde' : 'Playoffs' });
  const [view, setView] = useState<View>(knockout && (league.cup || !league.matches.some((m) => isRegular(m) && m.status === 'scheduled')) ? 'knockout' : 'now');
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

/** Ohne `slug` ist es die Seite der Liga, dann sind alle Favoriten markiert. Während gespielt wird, ist die Livetabelle die erste Ansicht. */
export function Standings({ slug, league }: Props) {
  const divided = isDivided(league);
  const live = !divided && hasLive(league);
  const [picked, setView] = useState<Scope | 'live' | 'divisions' | `c:${string}` | null>(null);
  const view = picked && (picked !== 'live' || live) ? picked : divided ? `c:${conferenceOf(league, slug).name}` as const : live ? 'live' : 'all';
  const whole = view === 'all' || view === 'live';
  const team = (x: string) => league.teams.find((t) => t.slug === x)!;
  let start = 1;
  const legend = league.zones.flatMap((z) => { const range = start === z.to ? `${z.to}` : `${start}–${z.to}`; start = z.to + 1; return z.label ? [[range, z.label]] : []; });
  const sections: Section[] = divided && view === 'divisions' ? divisions(league, slug) : divided && view.startsWith('c:') ? race(league, view.slice(2)) : [{ rows: view === 'live' ? standings(ifOver(league)) : standings(league, view as Scope) }];
  const cut = sections.flatMap((x) => x.rows).filter((r) => r.adjustment);
  return (
    <>
      <div class="toolbar">
        <Menu label="Ansicht" value={view} onChange={setView} options={[
          ...(divided ? [...league.conferences.map((c) => ({ value: `c:${c.name}` as const, label: c.name })), { value: 'divisions' as const, label: 'Divisionen' }] : []),
          ...(live ? [{ value: 'live' as const, label: 'Live' }] : []),
          { value: 'all', label: divided ? 'Ganze Liga' : 'Gesamt' }, { value: 'home', label: 'Heim' }, { value: 'away', label: 'Auswärts' }]} />
        {whole && (legend.length > 0 || cut.length > 0) && (
          <Info title={league.name}>
            {legend.length > 0 && <dl class="legend">{legend.map(([r, l]) => <div key={r}><dt>{r}</dt><dd>{l}</dd></div>)}</dl>}
            {cut.map((r) => <p key={r.slug}>{team(r.slug).name}: {Math.abs(r.adjustment)} {Math.abs(r.adjustment) === 1 ? 'Punkt' : 'Punkte'} Abzug</p>)}
          </Info>
        )}
        {divided && view.startsWith('c:') && <Info title="Playoffs"><p>{league.spots.division === 1 ? `Die Sieger der ${sections[0].cut! - league.spots.wild} Divisionen` : `Die ersten ${league.spots.division} jeder Division`} und die {league.spots.wild} besten Teams dahinter kommen in die Playoffs.</p></Info>}
      </div>
      {sections.map((x) => <Rows key={x.name ?? ''} section={x} league={league} slug={slug} line={(rank) => rank < x.rows.length && (x.cut === rank || (whole && league.zones.some((z) => z.to === rank)))} />)}
    </>
  );
}

export function Rows({ section: { name, rows }, league, slug, line }: { section: Section; league: League; slug: string; line: (rank: number) => boolean }) {
  const team = (x: string) => league.teams.find((t) => t.slug === x)!;
  const games = league.sport === 'basketball' || league.sport === 'american'; // dort zählen Siege und Niederlagen, nicht Punkte
  const { followed } = useStore();
  const now = playing(league.matches);
  const draws = games && league.matches.some((m) => counts(m) && m.hs === m.as);
  return (
    <table class={`standings${name ? ' group' : ''}`}>
      <thead><tr>{name ? <th scope="col" colSpan={2} class="group-name">{name}</th> : <><th scope="col"><span class="sr">Platz</span></th><th scope="col"><span class="sr">Verein</span></th></>}
        {games ? <><th scope="col"><abbr title="Siege">S</abbr></th><th scope="col"><abbr title="Niederlagen">N</abbr></th>{draws && <th scope="col"><abbr title="Unentschieden">U</abbr></th>}<th scope="col"><abbr title="Punktdifferenz">Diff</abbr></th></>
          : <><th scope="col"><abbr title="Spiele">Sp</abbr></th><th scope="col"><abbr title="Tordifferenz">Diff</abbr></th><th scope="col"><abbr title="Punkte">Pkt</abbr></th></>}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.slug} class={`${(slug ? r.slug === slug : followed.includes(r.slug)) ? 'own' : ''}${line(r.rank) ? ' zone' : ''}`}>
            <td class="rank">{r.rank}</td>
            <th scope="row"><span class="club-cell"><a class="club" href={teamUrl(r.slug)}><Logo team={team(r.slug)} size={28} /><span class="name">{team(r.slug).short}{r.adjustment ? '*' : ''}</span></a>
              <Playing match={now.get(r.slug)} own={r.slug} teams={league.teams} href={now.has(r.slug) ? gameUrl(r.slug, now.get(r.slug)!.id) : undefined} /></span></th>
            {games ? <><td class="points">{r.won}</td><td>{r.lost}</td>{draws && <td>{r.drawn}</td>}<td>{signed(r.diff)}</td></> : <><td>{r.played}</td><td>{signed(r.diff)}</td><td class="points">{r.points}</td></>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
