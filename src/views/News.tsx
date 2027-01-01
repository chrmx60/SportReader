import { useState } from 'preact/hooks';
import type { NewsItem } from '../lib/types';
import { ago, day, time } from '../lib/format';
import { teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Segments } from '../ui/parts';
import type { ViewProps } from './Team';
import './news.css';

export const NewsRow = ({ item: i, clock }: { item: NewsItem; clock?: boolean }) => (
  <a class="row news-row" href={i.url} target="_blank" rel="noopener noreferrer">
    <span class="headline">{i.title}</span>
    <small>{i.source}, {clock ? time(i.date) : ago(i.date)}</small>
  </a>
);

const PAGE = 30;

export function News({ slug }: ViewProps) {
  const s = useStore();
  const [kind, setKind] = useState<'article' | 'video'>('article');
  const [count, setCount] = useState(PAGE);
  const all = s.news[slug]?.items ?? [];
  const items = all.filter((i) => i.kind === kind);
  const links = teamOf(s, slug)?.links ?? [];
  const groups = new Map<string, NewsItem[]>();
  for (const i of items.slice(0, count)) groups.set(day(i.date, true), [...(groups.get(day(i.date, true)) ?? []), i]);
  return (
    <>
      {all.some((i) => i.kind === 'video') && <Segments label="Art" value={kind} onChange={(k) => { setKind(k); setCount(PAGE); }} options={[{ value: 'article', label: 'Artikel' }, { value: 'video', label: 'Videos' }]} />}
      {!items.length && <Empty title="Keine News" />}
      {kind === 'article' ? [...groups].map(([d, list]) => (
        <section key={d}><h3>{d}</h3><div class="list">{list.map((i) => <NewsRow key={i.url} item={i} clock />)}</div></section>
      )) : (
        <div class="videos">{items.slice(0, count).map((i) => (
          <a key={i.url} href={i.url} target="_blank" rel="noopener noreferrer">
            <img src={`https://i.ytimg.com/vi/${i.video}/mqdefault.jpg`} alt="" loading="lazy" width="320" height="180" />
            <span class="headline">{i.title}</span><small>{ago(i.date)}</small>
          </a>
        ))}</div>
      )}
      {items.length > count && <button type="button" class="big-button" onClick={() => setCount(count + PAGE)}>Mehr</button>}
      {links.length > 0 && (
        <section><h3>Kanäle</h3><div class="list">{links.map((l) => (
          <a key={l.url} class="row" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}<Icon name="chevron" size={14} /></a>
        ))}</div></section>
      )}
    </>
  );
}
