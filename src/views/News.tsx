import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { NewsItem } from '../lib/types';
import { leagueInfo } from '../lib/leagues';
import { seriesOf } from '../lib/series';
import { ago, day, time } from '../lib/format';
import { pullNews, teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Segments, Sheet } from '../ui/parts';
import './news.css';

/** Bing schneidet seine Vorschaubilder selbst zu, alle anderen kommen so, wie das Medium sie anbietet. */
const sized = (url: string, w: number, h: number) => (url.startsWith('https://www.bing.com/th?') ? `${url}&w=${w * 2}&h=${h * 2}&c=14` : url);
const broken = new Set<string>();
/** Bild zu einer Meldung. Lädt es nicht, verschwindet es. */
function Picture({ url, w, h, onLost }: { url: string; w: number; h: number; onLost: () => void }) {
  return <img class="picture" src={sized(url, w, h)} alt="" width={w} height={h} loading="lazy" decoding="async" referrerpolicy="no-referrer" onError={() => { broken.add(url); onLost(); }} />;
}
const usePicture = (i: NewsItem) => { const [lost, setLost] = useState(false); return { url: i.image && !lost && !broken.has(i.image) ? i.image : undefined, onLost: () => setLost(true) }; };

/** Meldung mit großem Bild: auf der Startseite zum Wischen, mit `lead` als Aufmacher der News. */
export function NewsCard({ item: i, logo, lead }: { item: NewsItem; logo?: ComponentChildren; lead?: boolean }) {
  const { url, onLost } = usePicture(i);
  return (
    <a class={`news-card${lead ? ' lead' : ''}`} href={i.url} target="_blank" rel="noopener noreferrer">
      {url ? <Picture url={url} w={lead ? 640 : 290} h={lead ? 360 : 172} onLost={onLost} /> : !lead && <span class="picture" />}
      <span class="headline">{i.title}</span>
      <small>{logo}<span>{i.source}, {lead ? time(i.date) : ago(i.date)}</span></small>
    </a>
  );
}

export function NewsRow({ item: i, clock }: { item: NewsItem; clock?: boolean }) {
  const [open, setOpen] = useState(false);
  const { url, onLost } = usePicture(i);
  return (
    <div class="row news-row">
      <a href={i.url} target="_blank" rel="noopener noreferrer">
        <span class="news-text"><span class="headline">{i.title}</span>
        <small>{i.source}, {clock ? time(i.date) : ago(i.date)}</small></span>
        {url && <Picture url={url} w={84} h={84} onLost={onLost} />}
      </a>
      {i.also && <button type="button" class="text-button" aria-label={`${i.also.length} weitere Medien`} onClick={() => setOpen(true)}>+{i.also.length}</button>}
      {open && (
        <Sheet title="Auch bei" fit onClose={() => setOpen(false)}>
          <div class="list">{i.also!.map((a) => (
            <a key={a.url} class="row" href={a.url} target="_blank" rel="noopener noreferrer">{a.source}<Icon name="chevron" size={14} /></a>
          ))}</div>
        </Sheet>
      )}
    </div>
  );
}

const PAGE = 30;

export function News({ slug }: { slug: string }) {
  const s = useStore();
  const [kind, setKind] = useState<'article' | 'video'>('article');
  const [count, setCount] = useState(PAGE);
  const all = s.news[slug]?.items ?? [];
  const stand = s.news[slug]?.updatedAt;
  // Beim Öffnen gleich nachsehen, wenn der letzte Datenlauf länger her ist.
  useEffect(() => { if (stand && Date.now() - Date.parse(stand) > 5 * 6e4) pullNews(slug); }, [slug, stand]);
  const items = all.filter((i) => i.kind === kind);
  const links = teamOf(s, slug)?.links ?? seriesOf(slug)?.links ?? leagueInfo(slug)?.links ?? [];
  // Die neueste Meldung mit Bild steht groß am Anfang ihres Tages.
  const lead = items.slice(0, 12).find((i) => i.image && !broken.has(i.image));
  const groups = new Map<string, NewsItem[]>();
  for (const i of items.slice(0, count)) groups.set(day(i.date, true), [...(groups.get(day(i.date, true)) ?? []), i]);
  return (
    <>
      {all.some((i) => i.kind === 'video') && <Segments label="Art" value={kind} onChange={(k) => { setKind(k); setCount(PAGE); }} options={[{ value: 'article', label: 'Artikel' }, { value: 'video', label: 'Videos' }]} />}
      {!items.length && <Empty title="Keine News" />}
      {kind === 'article' ? [...groups].map(([d, list]) => (
        <section key={d}><h3>{d}</h3>{lead && list.includes(lead) && <NewsCard item={lead} lead />}<div class="list">{list.filter((i) => i !== lead).map((i) => <NewsRow key={i.url} item={i} clock />)}</div></section>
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
