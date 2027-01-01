import { XMLParser } from 'fast-xml-parser';

const xml = new XMLParser({ ignoreAttributes: false, htmlEntities: true, processEntities: { enabled: true, maxTotalExpansions: 1e6, maxExpandedLength: 1e7 } });
/** Ticketbörsen und Wettseiten sind keine Nachrichten. */
const BLOCKED = /(^|\.)(tixio|viagogo|stubhub|ticombo|seatpick|bwin|tipico|bet365|wettbasis|wettfreunde|sportwetten)\./i;

const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const text = (x) => (x == null ? '' : typeof x === 'object' ? String(x['#text'] ?? '') : String(x));
const clean = (x) => text(x).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Bing verpackt Links in eine Weiterleitung. Zurück kommt die Originaladresse ohne Tracking. */
export function realUrl(link) {
  try {
    const u = new URL(link);
    const inner = u.hostname.endsWith('bing.com') ? u.searchParams.get('url') : null;
    const out = new URL(inner ?? link);
    if (!/^https?:$/.test(out.protocol)) return null;
    for (const k of [...out.searchParams.keys()]) if (/^(utm_|at_|wt_)/i.test(k)) out.searchParams.delete(k);
    return out.href;
  } catch {
    return null;
  }
}

export function parseRss(body, source) {
  return list(xml.parse(body)?.rss?.channel?.item).flatMap((i) => {
    const url = realUrl(text(i.link));
    const date = Date.parse(text(i.pubDate));
    const title = clean(i.title).replace(/^[:\s]+/, '');
    if (!url || !title || BLOCKED.test(new URL(url).hostname) || Number.isNaN(date)) return [];
    const from = clean(i['News:Source']).replace(/ (on|auf|über|bei|via) MSN.*$/i, '');
    return [{ title, url, source: from || source, date: new Date(date).toISOString(), kind: 'article', text: clean(i.description) }];
  });
}

export function parseYouTube(body, source) {
  return list(xml.parse(body)?.feed?.entry).map((e) => ({
    title: clean(e.title),
    url: `https://www.youtube.com/watch?v=${text(e['yt:videoId'])}`,
    source,
    date: new Date(text(e.published)).toISOString(),
    kind: 'video',
    video: text(e['yt:videoId']),
  }));
}

export function relevant(item, match, exclude) {
  const hay = `${item.title} ${item.text ?? ''}`;
  return (!match || new RegExp(match, 'i').test(hay)) && !(exclude && new RegExp(exclude, 'i').test(item.title));
}

const key = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '').slice(0, 60);

/** Alte und neue Einträge zusammenführen. Gleiche Adresse oder gleiche Überschrift zählt einmal. */
export function merge(old, fresh, { now = Date.now(), days = 120, max = 150 } = {}) {
  const seen = new Set();
  return [...old, ...fresh]
    .filter((i) => Date.parse(i.date) > now - days * 864e5 && Date.parse(i.date) < now + 36e5)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((i) => {
      const keys = [i.url, key(i.title)];
      if (keys.some((k) => seen.has(k))) return false;
      keys.forEach((k) => seen.add(k));
      return true;
    })
    .slice(0, max)
    .map(({ text: _, ...i }) => i);
}
