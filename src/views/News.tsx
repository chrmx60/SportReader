import { useEffect, useState } from 'preact/hooks';
import type { NewsItem } from '../lib/types';
import { ago, day, time } from '../lib/format';
import { teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Segments } from '../ui/parts';

export function collect(s: ReturnType<typeof useStore>, filter: string): NewsItem[] {
  const seen = new Set<string>();
  return (filter === 'alle' ? s.followed : [filter])
    .flatMap((slug) => s.news[slug]?.items ?? [])
    .filter((i) => !seen.has(i.url) && seen.add(i.url))
    .sort((a, b) => b.date.localeCompare(a.date));
}

export const NewsRow = ({ item: i, clock }: { item: NewsItem; clock?: boolean }) => (
  <a class={`row news-row${i.kind === 'video' ? ' video' : ''}`} href={i.url} target="_blank" rel="noopener noreferrer">
    <span class="text">
      <span class="headline">{i.title}</span>
      <span class="source">{i.kind === 'video' ? `${i.source} auf YouTube` : i.source}, {clock ? time(i.date) : ago(i.date)}</span>
    </span>
    {i.video && (
      <span class="thumb"><img src={`https://i.ytimg.com/vi/${i.video}/mqdefault.jpg`} alt="" loading="lazy" width="112" height="63" /><Icon name="play" size={18} /></span>
    )}
  </a>
);

const PAGE = 30;

export function News() {
  const s = useStore();
  const [filter, setFilter] = useState('alle');
  const [kind, setKind] = useState<'all' | 'article' | 'video'>('all');
  const [count, setCount] = useState(PAGE);
  useEffect(() => setCount(PAGE), [filter, kind]);
  const current = filter === 'alle' || s.followed.includes(filter) ? filter : 'alle';
  const items = collect(s, current).filter((i) => kind === 'all' || i.kind === kind);
  const groups = new Map<string, NewsItem[]>();
  for (const i of items.slice(0, count)) groups.set(day(i.date, true), [...(groups.get(day(i.date, true)) ?? []), i]);
  const channels = (current === 'alle' ? s.followed : [current]).map((x) => teamOf(s, x)).filter((t) => t?.links?.length);
  const nick = (slug: string) => { const t = teamOf(s, slug); return t?.nick ?? t?.short ?? slug; };
  return (
    <div class="news">
      <div class="filters">
        {s.followed.length > 1 && <Segments label="Verein" value={current} onChange={setFilter} options={[{ value: 'alle', label: 'Alle' }, ...s.followed.map((x) => ({ value: x, label: nick(x) }))]} />}
        <label class="select">
          <span class="sr">Art</span>
          <select value={kind} onChange={(e) => setKind(e.currentTarget.value as typeof kind)}>
            <option value="all">Artikel und Videos</option>
            <option value="article">Nur Artikel</option>
            <option value="video">Nur Videos</option>
          </select>
          <Icon name="updown" size={14} />
        </label>
      </div>
      {!items.length && <Empty title="Keine Nachrichten">In den letzten Wochen wurde nichts gefunden. Neue Vereine füllen sich innerhalb von drei Stunden.</Empty>}
      {[...groups].map(([d, list]) => (
        <section key={d}><h3>{d}</h3><div class="list">{list.map((i) => <NewsRow key={i.url} item={i} clock />)}</div></section>
      ))}
      {items.length > count && <button type="button" class="text-button more" onClick={() => setCount(count + PAGE)}>Ältere Nachrichten</button>}
      {channels.map((t) => (
        <section key={t!.slug}>
          <h3>{t!.name} direkt</h3>
          <div class="list">{t!.links!.map((l) => (
            <a key={l.url} class="row link-row" href={l.url} target="_blank" rel="noopener noreferrer"><span>{l.label}</span><Icon name="chevron" size={14} /></a>
          ))}</div>
        </section>
      ))}
    </div>
  );
}
