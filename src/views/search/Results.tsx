import { useEffect, useState } from 'preact/hooks';
import { fold } from '../../lib/catalog';
import { isAthlete } from '../../lib/athletes';
import { athletes, players, searchWorld, useLoad } from '../../lib/lookup';
import { lastEvent, nextEvent, SERIES, type SeriesInfo } from '../../lib/series';
import { SPORT_NAMES } from '../../lib/sports';
import { fixtures } from '../../lib/table';
import type { Team } from '../../lib/types';
import { athleteUrl, leagueUrl, playerUrl, sportUrl, teamUrl } from '../../router';
import { competitionsOf, leagueNameOf, peek, teamOf, useStore, visit } from '../../store';
import { Icon } from '../../ui/icons';
import { Empty, isLive, Logo, MatchRow } from '../../ui/parts';
import { EventRow } from '../sport/Calendar';
import { recent, remember, type Recent } from './recent';
import { Face } from '../athlete/Face';
import { AthleteRow, LeagueRow, Row, SeriesRow, TeamRow } from './rows';

/** Jedes Suchwort muss am Anfang eines Wortes stehen. */
const matcher = (q: string) => { const words = fold(q).split(' ').filter(Boolean); return (...names: (string | undefined)[]) => { const t = ` ${fold(names.filter(Boolean).join(' '))}`; return words.length > 0 && words.every((w) => t.includes(` ${w}`)); }; };

const Item = ({ item: r }: { item: Recent }) => (
  <li><a class="row" href={r.href} onClick={() => remember(r)}>{r.logo && isAthlete(r.logo) ? <Face slug={r.logo} size={36} /> : r.logo && <Logo team={teamOf(useStore(), r.logo)} slug={r.logo} size={36} />}<span class="what"><span class="name">{r.name}</span>{r.what && <small>{r.what}</small>}</span><Icon name="chevron" size={14} /></a></li>
);
/** Ohne Eingabe: was zuletzt aus der Suche geöffnet wurde. */
export const Recents = ({ list }: { list: Recent[] }) => <section><h2>Zuletzt</h2><ul class="list">{list.map((r) => <Item key={r.href} item={r} />)}</ul></section>;
export { recent };

/** Der beste Treffer beantwortet die häufigsten Fragen gleich selbst: Platz, letztes und nächstes Spiel. */
function BestTeam({ team, onOpen }: { team: Team; onOpen: () => void }) {
  const s = useStore();
  const list = fixtures(competitionsOf(s, team.slug), team.slug);
  const next = list.find((f) => isLive(f.match)) ?? list.find((f) => f.match.status === 'scheduled');
  const shown = [next, list.findLast((f) => f.match.status === 'final')].filter((f) => !!f);
  return (
    <div class="hit">
      <ul class="list"><TeamRow team={team} size={44} onOpen={onOpen} /></ul>
      <div class="list hit-games">{shown.map((f) => <MatchRow key={f.match.id} {...f} own={team.slug} />)}</div>
    </div>
  );
}
function BestSeries({ info, onOpen }: { info: SeriesInfo; onOpen: () => void }) {
  const data = useStore().series[info.key];
  const shown = data && !info.cup ? [nextEvent(data), lastEvent(data)].filter((e) => !!e) : [];
  return (
    <div class="hit">
      <ul class="list"><SeriesRow info={info} onOpen={onOpen} /></ul>
      {!info.cup && <div class="list hit-games">{shown.map((e) => <EventRow key={e.id} event={e} slug={info.key} />)}</div>}
    </div>
  );
}

export function Results({ q }: { q: string }) {
  const s = useStore();
  const hit = matcher(q);
  const leagues = s.index?.leagues ?? [];
  const f = fold(q);
  /** Genauer Name vor Favorit vor allem anderen */
  const rank = (slug: string, ...names: (string | undefined)[]) => (names.some((n) => n && fold(n) === f) ? 0 : 2) + (s.followed.includes(slug) ? 0 : 1) + (/ II$/.test(names.at(-1) ?? '') ? 0.5 : 0);
  const teams = [...new Map(leagues.flatMap((l) => l.teams).map((t) => [t.slug, t])).values()].filter((t) => hit(t.name, t.short, t.nick))
    .map((t) => [rank(t.slug, t.short, t.nick, t.name), t] as const).sort((a, b) => a[0] - b[0]);
  const series = SERIES.filter((x) => hit(x.name, x.sport)).map((x) => [rank(x.key, x.name, x.short, x.sport), x] as const).sort((a, b) => a[0] - b[0]);
  const competitions = leagues.filter((l) => hit(l.name, SPORT_NAMES[l.sport])).sort((a, b) => a.name.length - b.name.length);
  const exact = competitions.some((l) => fold(l.name) === f);
  const best = exact ? null : series[0] && series[0][0] <= (teams[0]?.[0] ?? 9) ? series[0][1].key : teams[0]?.[1].slug ?? null;
  const top = teams.find(([, t]) => t.slug === best)?.[1];
  const sport = series.find(([, x]) => x.key === best)?.[1];

  const local = useLoad('players', players);
  const people = q.length < 2 ? [] : (local.data?.players ?? []).filter((p) => hit(p.name)).sort((a, b) => Number(s.followed.includes(b.team)) - Number(s.followed.includes(a.team)));
  const solo = useLoad('athletes', athletes);
  const stars = q.length < 2 ? [] : (solo.data ?? []).filter((a) => hit(a[1])).slice(0, 8);
  const known = new Set([...stars.map((a) => a[5]), ...people.map((p) => p.id), ...teams.map(([, t]) => local.data?.clubs[t.slug]?.item)]);

  // Erst laden und weltweit suchen, wenn kurz nichts mehr getippt wird.
  const [settled, settle] = useState('');
  useEffect(() => { const t = setTimeout(() => settle(q), 450); return () => clearTimeout(t); }, [q]);
  const world = useLoad(settled.length > 2 ? `w:${settled}` : null, () => searchWorld(settled));
  const rest = (settled === q ? world.data ?? [] : []).filter((h) => !known.has(h.id));
  const waiting = q.length > 2 && (settled !== q || world.data === undefined);
  const others = teams.filter(([, t]) => t !== top).slice(0, 11).map(([, t]) => t);
  const indexed = !!s.index;
  useEffect(() => { const t = setTimeout(() => { if (best) visit(best); peek(others.slice(0, 5).map((x) => x.slug)); }, 200); return () => clearTimeout(t); }, [best, q, indexed]);

  const team = (t: Team) => () => remember({ href: teamUrl(t.slug), name: t.name, what: leagueNameOf(s, t.slug), logo: t.slug });
  const event = (x: SeriesInfo) => () => remember({ href: sportUrl(x.key), name: x.name, logo: x.key });
  return (
    <>
      {top && <BestTeam key={top.slug} team={top} onOpen={team(top)} />}
      {sport && <BestSeries key={sport.key} info={sport} onOpen={event(sport)} />}
      {competitions.length > 0 && <ul class="list">{competitions.map((l) => <LeagueRow key={l.key} league={l} sport onOpen={() => remember({ href: leagueUrl(l.key), name: l.name, what: SPORT_NAMES[l.sport], logo: l.key })} />)}</ul>}
      {series.length > (sport ? 1 : 0) && <ul class="list">{series.filter(([, x]) => x !== sport).map(([, x]) => <SeriesRow key={x.key} info={x} onOpen={event(x)} />)}</ul>}
      {others.length > 0 && <ul class="list">{others.map((t) => <TeamRow key={t.slug} team={t} onOpen={team(t)} />)}</ul>}
      {stars.length > 0 && (
        <section>
          <h2>Sportler</h2>
          <ul class="list">{stars.map(([slug, name, what, image, flag]) => <AthleteRow key={slug} slug={slug} name={name} what={what} face={{ name, image: image || undefined, flag: flag || undefined }} onOpen={() => remember({ href: athleteUrl(slug), name, what, logo: slug })} />)}</ul>
        </section>
      )}
      {people.length > 0 && (
        <section>
          <h2>Spieler</h2>
          <ul class="list">{people.slice(0, 8).map((p) => <Item key={p.id} item={{ href: playerUrl(p.team, p.id), name: p.name, what: teamOf(s, p.team)?.name, logo: p.team }} />)}</ul>
        </section>
      )}
      {rest.length > 0 && <section><h2>Weltweit</h2><div class="list">{rest.map((h) => <Row key={h.id} href={`#/fakten/${h.id}`} name={h.name} what={h.what} onOpen={() => remember({ href: `#/fakten/${h.id}`, name: h.name, what: h.what })} />)}</div></section>}
      {!series.length && !competitions.length && !teams.length && !people.length && !stars.length && !rest.length && !waiting && <Empty title={world.failed ? 'Keine Verbindung' : 'Nichts gefunden'} />}
    </>
  );
}
