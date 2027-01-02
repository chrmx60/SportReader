import { isAthlete } from '../lib/athletes';
import { leagueInfo } from '../lib/leagues';
import { seriesOf } from '../lib/series';
import { athleteUrl, leagueUrl, sportUrl, teamUrl } from '../router';
import { teamOf, useStore } from '../store';
import { Face, faceOf } from '../views/athlete/Face';
import { Logo } from './parts';

export interface Favorite { slug: string; name: string; short: string; url: string; kind: 'club' | 'league' | 'sport' | 'athlete'; picture: (size: number) => preact.ComponentChildren }

/** Alles, dem man folgen kann, in einer Form. Unbekanntes ergibt null und wird übergangen. */
export function useFavorites(): (slug: string) => Favorite | null {
  const s = useStore();
  return (slug) => {
    if (isAthlete(slug)) {
      // Aus einem geteilten Link kennt das Gerät den Namen noch nicht.
      const name = faceOf(slug, s.athletes[slug])?.name ?? slug.split('--')[1].split('-').map((w) => w.slice(0, 1).toUpperCase() + w.slice(1)).join(' ');
      return { slug, name, short: name, url: athleteUrl(slug), kind: 'athlete', picture: (size) => <Face slug={slug} size={size} /> };
    }
    const series = seriesOf(slug), league = leagueInfo(slug), team = series || league ? undefined : teamOf(s, slug);
    const logo = (size: number) => <Logo team={team} slug={slug} size={size} />;
    if (series) return { slug, name: series.name, short: series.short, url: sportUrl(slug), kind: 'sport', picture: logo };
    if (league) return { slug, name: s.index?.leagues.find((l) => l.key === slug)?.name ?? league.short, short: league.short, url: leagueUrl(slug), kind: 'league', picture: logo };
    return team ? { slug, name: team.name, short: team.short, url: teamUrl(slug), kind: 'club', picture: logo } : null;
  };
}
