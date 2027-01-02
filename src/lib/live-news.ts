import type { Source, SourceFile } from '../../scripts/lib/sources.mjs';
import type { NewsFile, NewsItem } from './types';

/** Adresse der Zwischenstelle aus worker/. Leer: nur Medien, die den Browser direkt zulassen. */
const PROXY: string = import.meta.env.VITE_NEWS_URL ?? 'https://sportreader-news.sportreader.workers.dev';
const OPEN = ['newsfeed.kicker.de', 'www.augsburger-allgemeine.de'];

const tools = () => Promise.all([import('../../scripts/lib/news.mjs'), import('../../scripts/lib/sources.mjs')]);
let merge: typeof import('../../scripts/lib/news.mjs').merge | undefined;
const found = new Map<string, NewsItem[]>();
const last = new Map<string, { at: number; run: Promise<void> }>();

/** Selbst Gefundenes zum Stand des Datenlaufs dazunehmen, bis der es auch kennt. */
export const withLive = (slug: string, file: NewsFile | null): NewsFile | null => {
  const extra = found.get(slug);
  return merge && extra?.length ? { updatedAt: file?.updatedAt ?? '', items: merge(file?.items ?? [], extra) } : file;
};

async function search(slug: string, list: () => Promise<SourceFile>) {
  const [[news, { pick }], { sources, rule }] = await Promise.all([tools(), list()]);
  merge = news.merge;
  const re = (p?: [string, string]) => p && new RegExp(...p);
  const match = { strong: re(rule.strong)!, weak: re(rule.weak), context: re(rule.context), never: re(rule.never), hosts: rule.hosts };
  const address = (s: Source, i: number) => (PROXY ? `${PROXY}/${slug}/${i}` : OPEN.includes(new URL(s.url).hostname) ? s.url : null);
  const fresh = await Promise.all(pick(sources, Math.floor(Date.now() / 6e4)).map(async (i) => {
    const s = sources[i];
    const url = address(s, i);
    if (!url) return [];
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12e3) });
      if (!res.ok) return [];
      const body = await res.text();
      if (s.video) return news.parseYouTube(body, s.source);
      return news.parseRss(body, s.source).filter((x) => (s.all ? !match.never?.test(x.title) : news.relevant(x, match))).map((x) => (s.bing ? { ...x, date: news.fromBing(x.date) } : x));
    } catch {
      return []; // eine Quelle darf fehlen
    }
  }));
  found.set(slug, news.merge(found.get(slug) ?? [], fresh.flat()));
}

/** Sofort neu suchen, höchstens einmal pro Minute. Wirft nie. */
export function searchNews(slug: string, list: () => Promise<SourceFile>): Promise<void> {
  const before = last.get(slug);
  if (before && Date.now() - before.at < 6e4) return before.run;
  const run = search(slug, list).catch(() => {});
  last.set(slug, { at: Date.now(), run });
  return run;
}
