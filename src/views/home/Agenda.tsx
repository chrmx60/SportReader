import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { coming, ownTeam, results, roundOf } from '../../lib/cup';
import { day, span, suffix, time } from '../../lib/format';
import { glance, roundNow } from '../../lib/rounds';
import { isOn, isTimed, lastEvent, moment, nextEvent, seriesOf } from '../../lib/series';
import { outcome } from '../../lib/table';
import { occasion, type Game } from '../../lib/today';
import type { League, Match } from '../../lib/types';
import { eventUrl, gameUrl, leagueUrl, sportUrl } from '../../router';
import { useStore } from '../../store';
import { isLive, Live, Logo, Result } from '../../ui/parts';

const Line = ({ href, logo, name, sub, children }: { href: string; logo: ComponentChildren; name: string; sub?: string; children?: ComponentChildren }) => (
  <a class="row match" href={href}>{logo}<span class="what"><span class="name">{name}</span>{sub && <small class="name">{sub}</small>}</span><span class="state">{children}</span></a>
);
const pair = (m: Match, teams: League['teams']) => [m.home, m.away].map((x) => teams.find((t) => t.slug === x)?.short ?? 'Offen').join(' – ');
/** Spielstand, Uhrzeit oder Tag */
function State({ m, dated }: { m: Match; dated?: boolean }) {
  if (isLive(m)) return <>{m.hs != null && <b>{m.hs}:{m.as}</b>}<Live /></>;
  if (m.status === 'final') return <><b>{m.hs}:{m.as}</b>{m.decided && <small>{suffix(m)}</small>}</>;
  return dated ? <><span>{day(m.utc)}</span>{!m.tentative && <small>{time(m.utc)}</small>}</> : m.tentative ? null : <span>{time(m.utc)}</span>;
}

const FEW = 4;
/** Was heute sonst noch gespielt wird, in den Ligen der Favoriten. */
export function Today({ games, title }: { games: { match: Match; league: League; own?: string }[]; title: string }) {
  const [all, setAll] = useState(false);
  const url = (m: Match, league: League, own?: string) => (seriesOf(league.key) && !own ? eventUrl(league.key, m.id) : gameUrl(own ?? m.home, m.id));
  return (
    <section>
      <h2>{title}</h2>
      <div class="list">{(all ? games : games.slice(0, FEW)).map(({ match: m, league, own }) => (
        <Line key={m.id} href={url(m, league, own)} name={pair(m, league.teams)} sub={league.name}
          logo={<span class="two">{[m.home, m.away].map((x) => <Logo key={x} team={league.teams.find((t) => t.slug === x)} size={40} />)}</span>}><State m={m} /></Line>
      ))}</div>
      {games.length > FEW && !all && <button type="button" class="text-button more" onClick={() => setAll(true)}>Alle {games.length} Spiele</button>}
    </section>
  );
}

/** Letztes und nächstes Spiel eines Vereins, soweit es nicht schon weiter oben steht. */
export const ClubLines = ({ slug, games }: { slug: string; games: Game[] }) => (
  <>{games.map((g) => {
    const { match: m, league } = g;
    const done = m.status === 'final';
    const what = occasion(g);
    return (
      <a class="row match" key={m.id} href={gameUrl(slug, m.id)}>
        <Logo team={league.teams.find((t) => t.slug === slug)} size={40} />
        <span class="what"><span class="name">{pair(m, league.teams)}</span><small class="name">{done ? day(m.utc) : 'Nächstes Spiel'}{what && `, ${what}`}</small></span>
        <span class="state"><State m={m} dated /></span>
        {done && <Result o={outcome(m, slug)} />}
      </a>
    );
  })}</>
);

/** Liga, Turnier oder Rennserie: Name, was gerade dran ist, und wann. */
export function OtherLine({ slug }: { slug: string }) {
  const s = useStore();
  const info = seriesOf(slug), data = s.series[slug], league = s.leagues[slug];
  const logo = <Logo slug={slug} size={40} />;
  if (!info) {
    const entry = s.index?.leagues.find((l) => l.key === slug);
    const { live, next, last } = glance(league?.matches ?? [], s.followed, 1);
    const m = live[0] ?? next[0] ?? last[0];
    return entry ? <Line href={leagueUrl(slug)} logo={logo} name={entry.name} sub={league && roundNow(league)}>{live.length ? <Live /> : m && <span>{day(m.utc)}</span>}</Line> : null;
  }
  if (info.cup) {
    const cup = data?.cup;
    const own = cup && ownTeam(cup, s.followed);
    const next = cup && coming(cup);
    const m = next?.find((x) => x.home === own || x.away === own) ?? next?.[0] ?? (cup && results(cup).at(-1));
    return <Line href={sportUrl(slug)} logo={logo} name={info.name} sub={m && roundOf(m)}>{m ? next?.some(isLive) ? <Live /> : <span>{day(m.utc)}</span> : cup?.start && <span>{day(`${cup.start}T12:00:00Z`)}</span>}</Line>;
  }
  // Touren haben jede Woche ein Turnier, hier zählen nur die großen.
  const shown = data && info.tour ? { ...data, events: data.events.filter((e) => e.big) } : data;
  const next = shown && nextEvent(shown), last = shown && lastEvent(shown), e = next ?? last;
  const on = next?.sessions?.some((x) => isOn(x));
  return (
    <Line href={e ? eventUrl(slug, e.id) : sportUrl(slug)} logo={logo} name={info.name} sub={e?.name}>
      {on ? <Live /> : e && (isTimed(e) && !e.minor ? <><span>{day(moment(e))}</span><small>{time(moment(e))}</small></> : <span>{span(e.start, e.end)}</span>)}
    </Line>
  );
}
