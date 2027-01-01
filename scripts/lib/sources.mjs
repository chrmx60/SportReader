/**
 * Quellenliste je Verein für die sofortige Suche in der App: sources/<kürzel>.json.
 * Die Zwischenstelle (worker/) ruft nur Adressen ab, die hier stehen.
 */
import { bingUrl } from './bing.mjs';

const plain = (r) => r && [r.source, r.flags];

export const sourceList = ({ queries, feeds = [], ...rule }, extra = [], allFeeds = false) => ({
  sources: [
    ...queries.map((q) => ({ url: bingUrl(q), source: 'Bing News', bing: true })),
    ...[...feeds, ...extra].map((f) => ({
      url: f.youtube ? `https://www.youtube.com/feeds/videos.xml?channel_id=${f.youtube}` : f.url,
      source: f.source,
      ...(f.youtube ? { video: true } : f.all || allFeeds ? { all: true } : {}),
    })),
  ],
  rule: { strong: plain(rule.strong), weak: plain(rule.weak), context: plain(rule.context), hosts: rule.hosts ?? [] },
});

/** Hauptbegriff immer, dazu zwei weitere reihum, dazu alle Feeds. Ergebnis sind Plätze in der Liste. */
export function pick(sources, turn) {
  const at = sources.map((s, i) => ({ ...s, i }));
  const [first, ...others] = at.filter((s) => s.bing);
  const more = others.length ? [0, 1].map((n) => others[(turn * 2 + n) % others.length]) : [];
  return [...new Set([first, ...more, ...at.filter((s) => !s.bing)].filter(Boolean).map((s) => s.i))];
}
