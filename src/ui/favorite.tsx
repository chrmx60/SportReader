import { leagueInfo } from '../lib/leagues';
import { seriesOf } from '../lib/series';
import { leagueUrl, sportUrl, teamUrl } from '../router';
import { teamOf, useStore } from '../store';
import { Logo } from './parts';

export interface Favorite { slug: string; name: string; short: string; url: string; kind: 'club' | 'league' | 'sport'; picture: (size: number) => preact.ComponentChildren }

/** Alles, dem man folgen kann, in einer Form. Unbekanntes ergibt null und wird übergangen. */
export function useFavorites(): (slug: string) => Favorite | null {
  const s = useStore();
  return (slug) => {
    const series = seriesOf(slug), league = leagueInfo(slug), team = series || league ? undefined : teamOf(s, slug);
    const logo = (size: number) => <Logo team={team} slug={slug} size={size} />;
    if (series) return { slug, name: series.name, short: series.short, url: sportUrl(slug), kind: 'sport', picture: logo };
    if (league) return { slug, name: s.index?.leagues.find((l) => l.key === slug)?.name ?? league.short, short: league.short, url: leagueUrl(slug), kind: 'league', picture: logo };
    return team ? { slug, name: team.name, short: team.short, url: teamUrl(slug), kind: 'club', picture: logo } : null;
  };
}
