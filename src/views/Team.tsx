import type { ComponentType } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { clubStyle } from '../lib/club';
import type { League } from '../lib/types';
import { standings } from '../lib/table';
import { back, switchTab, teamUrl, type Route, type Tab } from '../router';
import { leagueOf, refresh, teamOf, toggle, useStore, visit } from '../store';
import { Icon, type IconName } from '../ui/icons';
import { Empty, Logo } from '../ui/parts';
import { Overview } from './Overview';
import { Matches } from './Matches';
import { Table } from './Table';
import { News } from './News';
import { Stats } from './Stats';
import { Squad } from './Facts';
import { PlayerPage } from './Player';
import { Game } from './game/Game';

export interface ViewProps { slug: string; league: League }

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
  const league = leagueOf(s, slug);
  const hero = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const loaded = !!s.index;
  useEffect(() => visit(slug), [slug, loaded]);
  useEffect(() => {
    if (!hero.current) return;
    setCollapsed(false);
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), { rootMargin: '-90px 0px 0px 0px' });
    io.observe(hero.current);
    return () => io.disconnect();
  }, [!!team, big]);

  if (!team) return (
    <main class="page">
      <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
      {s.index && <Empty title="Verein nicht gefunden" />}
    </main>
  );
  const rank = league && standings(league).find((r) => r.slug === slug);
  const { view: View, label } = TABS.find((t) => t.id === tab)!;
  return (
    <div class="team" style={clubStyle(team)}>
      <header class={`club-bar${collapsed || !big ? ' collapsed' : ''}`}>
        <div>
          <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
          <span class="club-mini" aria-hidden="true"><Logo team={team} size={28} />{team.short}</span>
          {s.followed.includes(slug) ? <span class="icon-button" /> : <button type="button" class="icon-button" aria-label="Verein hinzufügen" onClick={() => toggle(slug)}><Icon name="plus" size={22} /></button>}
        </div>
      </header>
      {big ? (
        <div class="club-hero" ref={hero}>
          <div class="club-id">
            <Logo team={team} size={76} />
            <span><h1 class="club-name">{team.name}</h1><span class="club-sub">{rank?.played ? `Platz ${rank.rank}, ` : ''}{league?.name}</span></span>
          </div>
        </div>
      ) : sub && sub !== 'spiel' ? <p class="sr">{team.name}</p> : <h1 class="sr">{team.name}</h1>}
      <main class={`page${big ? '' : ' slim'}`} aria-label={sub ? undefined : label}>
        {sub === 'kader' ? <Squad slug={slug} />
          : sub === 'spieler' && id ? <PlayerPage key={id} id={id} start={origin.current === 'kader' ? 'profile' : 'numbers'} slug={slug} league={league} year={more} />
          : league && sub === 'spiel' && id ? <Game key={id} id={id} slug={slug} league={league} />
          : league ? <View key={`${slug}/${tab}`} slug={slug} league={league} />
          : s.error ? <Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty> : null}
      </main>
      <nav class="tabs" aria-label="Bereiche">
        {TABS.map((t) => (
          <a key={t.id} href={teamUrl(slug, t.id)} aria-current={t.id === tab ? 'page' : undefined}
            onClick={(e) => { e.preventDefault(); if (t.id === tab && !sub) scrollTo({ top: 0, behavior: 'smooth' }); else switchTab(slug, t.id); }}>
            <Icon name={t.icon} size={24} /><span>{t.label}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
