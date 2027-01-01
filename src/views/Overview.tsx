import { fixtures } from '../lib/table';
import { gameUrl, teamUrl } from '../router';
import { useStore } from '../store';
import { Duel, isLive, MatchRow } from '../ui/parts';
import { Icon } from '../ui/icons';
import { NewsRow } from './News';
import type { ViewProps } from './Team';

export function Overview({ slug, league, leagues }: ViewProps) {
  const s = useStore();
  const list = fixtures(leagues, slug);
  const main = list.find((f) => isLive(f.match)) ?? list.find((f) => f.match.status === 'scheduled');
  const last = list.filter((f) => f.match.status === 'final').slice(-3).reverse();
  const news = (s.news[slug]?.items ?? []).filter((i) => i.kind === 'article').slice(0, 3);
  return (
    <>
      {main && <a class="duel-button" href={gameUrl(slug, main.match.id)}><Duel {...main} /></a>}
      {league.sport !== 'american' && <a class="row squad-link" href={teamUrl(slug, 'kader')}>Kader<Icon name="chevron" size={14} /></a>}
      {last.length > 0 && <section><h2>Zuletzt</h2><div class="list">{last.map((f) => <MatchRow key={f.match.id} {...f} own={slug} />)}</div></section>}
      {news.length > 0 && <section><h2><a href={teamUrl(slug, 'news')}>News<Icon name="chevron" size={16} /></a></h2><div class="list">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div></section>}
    </>
  );
}
