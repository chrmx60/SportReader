import { useState } from 'preact/hooks';
import type { Match } from '../lib/types';
import { matchesOf } from '../lib/table';
import { teamUrl } from '../router';
import { useStore } from '../store';
import { Duel, isLive, MatchRow } from '../ui/parts';
import { MatchSheet } from '../ui/MatchSheet';
import { Icon } from '../ui/icons';
import { factsReady } from './Facts';
import { NewsRow } from './News';
import type { ViewProps } from './Team';

export function Overview({ slug, league }: ViewProps) {
  const s = useStore();
  const [open, setOpen] = useState<Match | null>(null);
  const list = matchesOf(league, slug);
  const main = list.find(isLive) ?? list.find((m) => m.status === 'scheduled');
  const last = list.filter((m) => m.status === 'final').slice(-3).reverse();
  const news = (s.news[slug]?.items ?? []).filter((i) => i.kind === 'article').slice(0, 3);
  return (
    <>
      {main && <button type="button" class="duel-button" onClick={() => setOpen(main)}><Duel match={main} league={league} /></button>}
      {last.length > 0 && <section><h2>Zuletzt</h2><div class="list">{last.map((m) => <MatchRow key={m.id} match={m} league={league} own={slug} onOpen={setOpen} />)}</div></section>}
      {news.length > 0 && <section><h2><a href={teamUrl(slug, 'news')}>News</a></h2><div class="list">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div></section>}
      {factsReady && <section><a class="row" href={`#/fakten/${slug}`}>Kader<Icon name="chevron" size={14} /></a></section>}
      {open && <MatchSheet match={open} league={league} own={slug} onClose={() => setOpen(null)} />}
    </>
  );
}
