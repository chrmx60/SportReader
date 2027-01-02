import type { SeriesInfo } from '../../lib/series';
import { SPORT_NAMES } from '../../lib/sports';
import type { Sport, Team } from '../../lib/types';
import { athleteUrl, leagueUrl, sportUrl, teamUrl } from '../../router';
import { leagueOf, leagueNameOf, toggle, useStore } from '../../store';
import { isDivided, place, placeIn } from '../../lib/divisions';
import { Icon } from '../../ui/icons';
import { Logo } from '../../ui/parts';
import { Face, type FaceOf } from '../athlete/Face';
import './search.css';

export const Toggle = ({ slug, name }: { slug: string; name: string }) => {
  const on = useStore().followed.includes(slug);
  return <button type="button" class="icon-button" aria-pressed={on} aria-label={`${name} ${on ? 'entfernen' : 'hinzufügen'}`} onClick={() => toggle(slug)}><Icon name={on ? 'check' : 'plus'} size={20} /></button>;
};

/** Verein mit Platz und Liga. Der Platz kommt dazu, sobald die Liga geladen ist. */
export function TeamRow({ team, size = 36, onOpen }: { team: Team; size?: number; onOpen?: () => void }) {
  const s = useStore();
  const league = leagueOf(s, team.slug);
  const row = league && !league.stages && place(league, team.slug);
  const where = leagueNameOf(s, team.slug);
  return (
    <li class="row">
      <a class="search-team" href={teamUrl(team.slug)} onClick={onOpen}><Logo team={team} size={size} /><span class="what"><span class="name">{team.name}</span><small class="name">{row && row.played ? `Platz ${row.rank}, ` : ''}{row && row.played && isDivided(league) ? placeIn(league, team.slug) : where}</small></span></a>
      <Toggle slug={team.slug} name={team.name} />
    </li>
  );
}

export function LeagueRow({ league: l, sport, onOpen }: { league: { key: string; name: string; sport: Sport }; /** Sportart dazuschreiben */ sport?: boolean; onOpen?: () => void }) {
  return (
    <li class="row">
      <a class="search-team" href={leagueUrl(l.key)} onClick={onOpen}><Logo slug={l.key} size={36} /><span class="what"><span class="name">{l.name}</span>{sport && <small>{SPORT_NAMES[l.sport]}</small>}</span></a>
      <Toggle slug={l.key} name={l.name} />
    </li>
  );
}

export function SeriesRow({ info, onOpen }: { info: SeriesInfo; onOpen?: () => void }) {
  return (
    <li class="row">
      <a class="search-team" href={sportUrl(info.key)} onClick={onOpen}><Logo slug={info.key} size={36} /><span class="what"><span class="name">{info.name}</span></span></a>
      <Toggle slug={info.key} name={info.name} />
    </li>
  );
}

export function AthleteRow({ slug, name, what, face, onOpen }: { slug: string; name: string; what: string; face?: FaceOf; onOpen?: () => void }) {
  return (
    <li class="row">
      <a class="search-team" href={athleteUrl(slug)} onClick={onOpen}><Face slug={slug} of={face} size={36} /><span class="what"><span class="name">{name}</span><small>{what}</small></span></a>
      <Toggle slug={slug} name={name} />
    </li>
  );
}

export const Row = ({ href, name, what, onOpen }: { href: string; name: string; what?: string; onOpen?: () => void }) => (
  <a class="row" href={href} onClick={onOpen}><span class="what"><span class="name">{name}</span>{what && <small>{what}</small>}</span><Icon name="chevron" size={14} /></a>
);
