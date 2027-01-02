import type { ComponentType } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { League } from '../lib/types';
import { NO_LEAGUE } from '../lib/club';
import { place, placeIn } from '../lib/divisions';
import { fixtures } from '../lib/table';
import { mainGame, occasion, standing } from '../lib/today';
import { gameUrl, teamUrl, type Route, type Tab } from '../router';
import { competing, competitionsOf, pullNews, refresh, teamOf, useStore, visit } from '../store';
import { Frame, Missing } from '../ui/Frame';
import type { IconName } from '../ui/icons';
import { Duel, Empty, Logo } from '../ui/parts';
import { Overview } from './Overview';
import { Matches } from './Matches';
import { Table } from './Table';
import { News } from './News';
import { Stats } from './Stats';
import { Squad } from './Facts';
import { PlayerPage } from './Player';
import { useLive, withLive } from '../lib/live';
import { Game } from './game/Game';

/** `league` ist die Liga, `leagues` alle Wettbewerbe des Vereins. */
export interface ViewProps { slug: string; league: League; leagues: League[] }

const TABS: { id: Tab; label: string; icon: IconName; view: ComponentType<ViewProps> }[] = [
  { id: 'aktuell', label: 'Aktuell', icon: 'house', view: Overview },
  { id: 'spiele', label: 'Spiele', icon: 'calendar', view: Matches },
  { id: 'tabelle', label: 'Tabelle', icon: 'table', view: Table },
  { id: 'news', label: 'News', icon: 'news', view: News },
  { id: 'statistik', label: 'Statistik', icon: 'stats', view: Stats },
];

/** Der Verein. Nur „Aktuell“ hat den großen Kopf, alles andere beginnt direkt mit dem Inhalt. */
export function TeamPage({ route }: { route: Route & { name: 'team' } }) {
  const { slug, sub, id, more } = route;
  // Auf Unterseiten bleibt der Tab markiert, aus dem man kommt.
  const last = useRef<Tab>(sub === 'spieler' ? 'statistik' : sub === 'spiel' ? 'spiele' : 'aktuell');
  const tab = (last.current = route.tab ?? last.current);
  const origin = useRef(sub); // von welcher Unterseite aus ein Spieler geöffnet wurde
  if (sub !== 'spieler') origin.current = sub;
  const big = tab === 'aktuell' && !sub;
  const s = useStore();
  const team = teamOf(s, slug);
  const leagues = competitionsOf(s, slug);
  const league = leagues[0];
  const loaded = !!s.index;
  useEffect(() => visit(slug), [slug, loaded]);
  const main = mainGame(fixtures(leagues, slug).map((f) => ({ ...f, own: slug })));
  const now = useLive(big ? main?.league : undefined, main?.match)?.now;
  if (!team) return <Missing>{s.index && <Empty title="Verein nicht gefunden" />}</Missing>;
  // Ohne Liga in der App, etwa nach einem Abstieg, bleiben die News.
  if (!competing(s, slug)) return (
    <Frame slug={slug} name={team.name} short={team.short} colors={team.colors} logo={(size) => <Logo team={team} size={size} />} sub={NO_LEAGUE} big tab="news" tabs={[]}>
      <News slug={slug} />
    </Frame>
  );
  const rank = league && place(league, slug);
  const live = main && withLive(main.match, now ?? undefined);
  const { view: View } = TABS.find((t) => t.id === tab)!;
  return (
    <Frame slug={slug} name={team.name} short={team.short} colors={team.colors} logo={(size) => <Logo team={team} size={size} />}
      sub={`${rank?.played ? `Platz ${rank.rank}, ${placeIn(league, slug)}` : league?.name ?? ''}`}
      at={league?.updatedAt} also={tab === 'news' && !sub ? () => pullNews(slug) : undefined} big={big} hero={main ? <a class="duel-button" href={gameUrl(slug, main.match.id)}><Duel {...main} match={live!} now={now?.text} own={slug} under={(x) => standing(main.league, x)} what={occasion(main)} /></a> : !league && !s.error ? <span class="duel-button" /> : undefined} inner={!!sub} titled={!!sub && sub !== 'spiel'} tab={tab} tabs={TABS.map((t) => ({ ...t, url: teamUrl(slug, t.id) }))}>
      {sub === 'kader' ? <Squad slug={slug} />
        : sub === 'spieler' && id ? <PlayerPage key={id} id={id} start={origin.current === 'kader' ? 'profile' : 'numbers'} slug={slug} league={league} year={more} />
        : league && sub === 'spiel' && id ? <Game key={id} id={id} slug={slug} league={leagues.find((l) => l.matches.some((m) => m.id === id)) ?? league} />
        : league ? <View key={`${slug}/${tab}`} slug={slug} league={league} leagues={leagues} />
        : s.error ? <Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty> : null}
    </Frame>
  );
}
