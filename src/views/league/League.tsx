import type { ComponentType } from 'preact';
import { useEffect } from 'preact/hooks';
import { leagueInfo } from '../../lib/leagues';
import { hasTree } from '../../lib/cup';
import { roundNow } from '../../lib/rounds';
import { SPORT_NAMES } from '../../lib/sports';
import { isRegular } from '../../lib/table';
import type { League } from '../../lib/types';
import { leagueUrl, type Route, type Tab } from '../../router';
import { pullNews, refresh, useStore, visit } from '../../store';
import { Frame, Missing } from '../../ui/Frame';
import type { IconName } from '../../ui/icons';
import { Empty, Logo } from '../../ui/parts';
import { News } from '../News';
import { Competition } from '../Table';
import { LeagueGames } from './Games';
import { LeagueNow } from './Now';
import { LeagueStats } from './LeagueStats';

export interface LeagueProps { slug: string; league: League }
const TABS: { id: Tab; label: string; icon: IconName; view: ComponentType<LeagueProps> }[] = [
  { id: 'aktuell', label: 'Aktuell', icon: 'house', view: LeagueNow },
  { id: 'spiele', label: 'Spiele', icon: 'calendar', view: LeagueGames },
  { id: 'tabelle', label: 'Tabelle', icon: 'table', view: ({ league }) => <Competition slug="" league={league} /> },
  { id: 'news', label: 'News', icon: 'news', view: News },
  { id: 'statistik', label: 'Statistik', icon: 'stats', view: LeagueStats },
];

/** Liga oder Europapokal, gleicher Aufbau wie ein Verein. */
export function LeaguePage({ route: { slug, tab } }: { route: Route & { name: 'league' } }) {
  const s = useStore();
  const loaded = !!s.index;
  const entry = s.index?.leagues.find((l) => l.key === slug);
  const info = leagueInfo(slug);
  const league = s.leagues[slug];
  useEffect(() => { if (entry) visit(slug); }, [slug, loaded]);
  if (!entry) return <Missing>{s.index && <Empty title="Liga nicht gefunden" />}</Missing>;
  const { view: View } = TABS.find((t) => t.id === tab)!;
  const noTable = league && hasTree(league) && !league.matches.some((m) => isRegular(m));
  return (
    <Frame slug={slug} name={entry.name} short={info?.short ?? entry.name} colors={info?.colors ?? ['#3A3A3C', '#FFFFFF']} logo={(size) => <Logo slug={slug} size={size} />}
      sub={[SPORT_NAMES[entry.sport], league && roundNow(league)].filter(Boolean).join(', ')}
      at={league?.updatedAt} also={tab === 'news' ? () => pullNews(slug) : undefined} neutral big={tab === 'aktuell'} tab={tab}
      tabs={TABS.map((t) => ({ ...t, label: t.id === 'tabelle' && noTable ? 'Turnier' : t.label, url: leagueUrl(slug, t.id) }))}>
      {league ? <View key={tab} slug={slug} league={league} />
        : s.error ? <Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty> : null}
    </Frame>
  );
}
