import { place } from '../lib/divisions';
import { seriesOf } from '../lib/series';
import { fixtures } from '../lib/table';
import { mainGame } from '../lib/today';
import { leagueUrl, sportUrl, teamUrl } from '../router';
import { useStore } from '../store';
import { MatchRow } from '../ui/parts';
import { Icon } from '../ui/icons';
import { NewsRow } from './News';
import type { ViewProps } from './Team';

/** Das nächste Spiel steht schon im Kopf. */
export function Overview({ slug, league, leagues }: ViewProps) {
  const s = useStore();
  const list = fixtures(leagues, slug);
  const main = mainGame(list.map((f) => ({ ...f, own: slug })));
  const last = list.filter((f) => f.match.status === 'final' && f.match.id !== main?.match.id).slice(-3).reverse();
  const news = (s.news[slug]?.items ?? []).filter((i) => i.kind === 'article').slice(0, 3);
  const rank = league.stages ? undefined : place(league, slug);
  return (
    <>
      <div class="list ways">
        <a class="row" href={seriesOf(league.key) ? sportUrl(league.key) : leagueUrl(league.key)}><span class="name">{league.name}</span>{!!rank?.played && <span class="way-note">Platz {rank.rank}</span>}<Icon name="chevron" size={14} /></a>
        {league.sport !== 'american' && <a class="row" href={teamUrl(slug, 'kader')}>Kader<Icon name="chevron" size={14} /></a>}
      </div>
      {last.length > 0 && <section><h2>Zuletzt</h2><div class="list">{last.map((f) => <MatchRow key={f.match.id} {...f} own={slug} />)}</div></section>}
      {news.length > 0 && <section><h2><a href={teamUrl(slug, 'news')}>News<Icon name="chevron" size={16} /></a></h2><div class="list">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div></section>}
    </>
  );
}
