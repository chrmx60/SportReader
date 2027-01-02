/**
 * Quellenliste je Verein für die sofortige Suche in der App: sources/<kürzel>.json.
 * Die Zwischenstelle (worker/) ruft nur Adressen ab, die hier stehen.
 */
import { bingUrl } from './bing.mjs';

const plain = (r) => r && [r.source, r.flags];

export const sourceList = ({ queries, feeds = [], ...rule }, extra = [], allFeeds = false) => ({
  sources: [
    ...queries.map((q) => ({ url: bingUrl(q), source: 'Bing News', bing: true, ...(q.lang === 'en' ? { en: true } : {}) })),
    ...[...feeds, ...extra].map((f) => ({
      url: f.youtube ? `https://www.youtube.com/feeds/videos.xml?channel_id=${f.youtube}` : f.url,
      source: f.source,
      ...(f.youtube ? { video: true } : f.all || allFeeds ? { all: true } : {}),
    })),
  ],
  rule: { strong: plain(rule.strong), weak: plain(rule.weak), context: plain(rule.context), never: plain(rule.never), hosts: rule.hosts ?? [] },
});

/** Hauptbegriff immer, dazu ein englischer und ein weiterer, beide reihum. Ohne englische zwei weitere. */
export function choose(queries, turn, english = (q) => q.lang === 'en') {
  const [first, ...others] = queries;
  const en = others.filter(english), rest = others.filter((q) => !english(q));
  const more = en.length ? [en[turn % en.length], rest[turn % rest.length]] : [0, 1].map((n) => rest[(turn * 2 + n) % rest.length]);
  return [...new Set([first, ...more])].filter(Boolean);
}
/** Dazu alle Feeds. Ergebnis sind Plätze in der Liste. */
export function pick(sources, turn) {
  const at = sources.map((s, i) => ({ ...s, i }));
  return [...choose(at.filter((s) => s.bing), turn, (s) => s.en), ...at.filter((s) => !s.bing)].map((s) => s.i);
}
