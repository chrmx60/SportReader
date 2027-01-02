import { duelColors } from '../../lib/club';
import { day, suffix, time } from '../../lib/format';
import { occasion, standing, type Game } from '../../lib/today';
import { gameUrl } from '../../router';
import { isLive, Live, Logo } from '../../ui/parts';

/** Das wichtigste Spiel, groß in den Farben beider Vereine. */
export function Hero({ game }: { game: Game }) {
  const { match: m, league, own } = game;
  const team = (slug: string) => league.teams.find((t) => t.slug === slug);
  const [mine, other] = duelColors(team(own), team(m.home === own ? m.away : m.home));
  const [left, right] = m.home === own ? [mine, other] : [other, mine];
  const side = (slug: string) => <span class="hero-side"><strong>{team(slug)?.short}</strong><small>{standing(league, slug)}</small></span>;
  const what = [suffix(m), occasion(game)].filter(Boolean).join(', ');
  return (
    <a class="hero" href={gameUrl(own, m.id)}>
      <span class="hero-field" style={{ background: left }} aria-hidden="true"><i style={{ background: right }} /><Logo team={team(m.home)} size={112} /><Logo team={team(m.away)} size={112} /></span>
      <span class="hero-info">
        {side(m.home)}
        <span class="hero-mid">
          {m.hs != null ? <strong>{m.hs}:{m.as}</strong> : m.tentative ? <strong class="date">{day(m.utc)}</strong> : <strong>{time(m.utc)}</strong>}
          {isLive(m) ? <Live /> : !(m.tentative && m.hs == null) && <small>{day(m.utc)}</small>}
          {what && <small>{what}</small>}
        </span>
        {side(m.away)}
      </span>
    </a>
  );
}
