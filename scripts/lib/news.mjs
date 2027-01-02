import { XMLParser } from 'fast-xml-parser';

const xml = new XMLParser({ ignoreAttributes: false, htmlEntities: true, processEntities: { enabled: true, maxTotalExpansions: 1e6, maxExpandedLength: 1e7 } });
/** Ticketbörsen, Wettseiten und automatisch umgeschriebene Artikel sind keine Nachrichten. */
const BLOCKED = /(^|\.)(tixio|viagogo|stubhub|ticombo|seatpick|bwin|tipico|bet365|wettbasis|wettfreunde|sportwetten|lomazoma|loewenmagazin|oddschecker|fanduel|draftkings|covers|sportsbettingdime|pickswise|actionnetwork|dimers|sportskeeda)\./i;
const NOISE = /^Nachrichten-Archiv|Wer (zeigt|überträgt)|live im (Free-)?TV|im (Live-?)?Stream sehen|Wett-?Tipps?\b|Wettquoten|Prognose & Quoten|\b(how|where) to watch\b|live stream|TV channel|best bets|free bets?|\bbetting\b|odds,|\bpredictions?\b|AI models|fixtures and results|TicketsMatchday|promo code/i;
/** Ressortseiten wie /sport/ statt eines Artikels */
const SECTION = /^(\/[a-z]+){0,2}\/?$/;
/** Portale, die Artikel anderer Medien übernehmen. Das Original steht vorn. */
const PORTAL = /(^|\.)(msn|yahoo|onefootball|newsbreak)\./i;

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

const blocked = (url, title) => {
  const u = new URL(url);
  return BLOCKED.test(u.hostname) || (SECTION.test(u.pathname) && !u.search) || NOISE.test(title);
};

/**
 * Bing nennt seine Zeiten GMT, sie liegen aber sieben Stunden zurück (Pazifikzeit).
 * Geprüft am 1.1.2027 an 14 Artikeln, die auch in den Feeds der Medien standen.
 */
export const fromBing = (iso, now = Date.now()) => new Date(Math.max(Date.parse(iso), Math.min(Date.parse(iso) + 7 * 36e5, now))).toISOString();

/** Zählpixel, Logos und Platzhalter sind keine Bilder zum Artikel. */
const NO_IMAGE = /vgwort|\.(gif|svg)(\?|$)|pixel|placeholder|platzhalter|[/_-]logo[._-]|gravatar|emoji/i;
/** Vorschaubild, das der Feed selbst mitgibt. Geladen wird es nur im Browser. */
function imageOf(i) {
  const attached = ['enclosure', 'media:content', 'media:thumbnail'].flatMap((k) => list(i[k])).filter((x) => !x['@_type'] || /^image/.test(x['@_type'])).map((x) => x['@_url']);
  const inside = [i.description, i['content:encoded']].flatMap((x) => [...text(x).matchAll(/<img\b[^>]*?\bsrc=["']([^"']+)/gi)].map((m) => m[1].replaceAll('&amp;', '&')));
  return [text(i['News:Image']), ...attached, ...inside].filter(Boolean).map((u) => u.replace(/^http:/, 'https:')).find((u) => /^https:\/\//.test(u) && u.length < 400 && !NO_IMAGE.test(u));
}

export function parseRss(body, source) {
  return list(xml.parse(body)?.rss?.channel?.item).flatMap((i) => {
    const url = realUrl(text(i.link));
    const date = Date.parse(text(i.pubDate));
    const title = clean(i.title).replace(/^[:\s]+/, '');
    if (!url || !title || Number.isNaN(date) || blocked(url, title)) return [];
    const from = clean(i['News:Source']).replace(/ (on|auf|über|bei|via) MSN.*$/i, '');
    const name = from || source;
    const cut = title.replace(/\s+[|–-]\s+([^|]+)$/, (all, end) => (key(end) === key(name) ? '' : all));
    return [{ title: cut, url, source: name, date: new Date(date).toISOString(), kind: 'article', image: imageOf(i), text: clean(i.description) }];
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

const SPEAKS = (words, flags) => new RegExp(`(?<![\\p{L}\\d])(?:${words})(?![\\p{L}\\d])`, flags);
const OTHER = SPEAKS("le|les|des|du|une|est|sur|dans|avec|pour|sans|qui|que|et|il|lo|gli|della|delle|dei|dello|di|che|per|con|sul|nel|alla|tutti|sono|quando|può|el|los|las|del|una|por|para|como|y|su|het|een|voor|niet", 'gu');
const OURS = SPEAKS("der|die|das|und|ist|nicht|mit|für|von|im|auf|nach|bei|ein|eine|vor|zum|zur|gegen|sich|wird|the|of|and|to|is|for|with|on|at|from|after|his|her|as|by|has|how|why|what|who", 'iu');
/** Überschrift auf Französisch, Italienisch oder Spanisch: zwei fremde Funktionswörter und keine deutschen oder englischen */
export const foreign = (title) => new Set(title.toLowerCase().match(OTHER)).size > 1 && !OURS.test(title);

/**
 * Meint der Treffer wirklich den Verein? `strong` reicht allein,
 * `weak` (Spitzname, Stadt) nur zusammen mit `context`.
 */
export function relevant(item, { strong, weak, context, never, hosts = [] }) {
  if (never?.test(item.title) || foreign(item.title)) return false;
  const host = new URL(item.url).hostname.replace(/^www\./, '');
  if (hosts.includes(host)) return true;
  // Der Name des Mediums (Presse Augsburg) sagt nichts über den Inhalt.
  const hay = `${item.title} ${item.text ?? ''}`.replaceAll(item.source || '\n', ' ');
  return strong.test(hay) || !!(weak && context && weak.test(hay) && context.test(`${hay} ${item.source ?? ''} ${host}`));
}

const address = (url) => {
  const u = new URL(url);
  return u.hostname.replace(/^(www|m|amp)\./, '') + u.pathname.replace(/\/(amp\/?)?$/, '') + u.search;
};
const plain = (t) => t.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
const key = (t) => plain(t).replace(/[^\p{L}\p{N}]/gu, '');
const words = (t) => new Set(plain(t).match(/\p{L}{3,}/gu) ?? []);
const numbers = (t) => (t.match(/\d+/g) ?? []).sort().join();

/** Dieselbe Agenturmeldung, leicht anders betitelt. Andere Zahlen heißen andere Meldung (Teil 1, Teil 2). */
function same(a, b) {
  if (a.key === b.key) return true;
  if (a.host === b.host || a.numbers !== b.numbers || Math.abs(a.time - b.time) > 2 * 864e5) return false;
  const small = Math.min(a.words.size, b.words.size);
  let both = 0;
  for (const w of a.words) if (b.words.has(w)) both++;
  return small >= 5 && (both / small >= 0.9 || both / (a.words.size + b.words.size - both) >= 0.75);
}

/** Alte und neue Einträge zusammenführen. Dieselbe Meldung zählt einmal, weitere Medien stehen in `also`. */
export function merge(old, fresh, { now = Date.now(), days = 120, max = 300 } = {}) {
  const taken = new Set(old.flatMap((i) => (i.also ?? []).map((a) => address(a.url))));
  const groups = [];
  // Bilder merken: Der erste Fund einer Meldung hat oft keins.
  const pictures = new Map(fresh.filter((i) => i.image).map((i) => [address(i.url), i.image]));
  const order = [...old, ...fresh]
    .filter((i) => i.kind === 'video' || !(NOISE.test(i.title) || foreign(i.title)))
    .filter((i) => Date.parse(i.date) > now - days * 864e5 && Date.parse(i.date) < now + 36e5)
    .map(({ text: _, ...item }) => {
      const host = new URL(item.url).hostname;
      const image = item.image ?? pictures.get(address(item.url));
      if (image) item.image = image; else delete item.image;
      return { item, host, portal: PORTAL.test(host), time: Date.parse(item.date), key: key(item.title), words: words(item.title), numbers: numbers(item.title) };
    })
    .sort((a, b) => a.portal - b.portal || a.time - b.time);
  for (const c of order) {
    const at = address(c.item.url);
    if (taken.has(at)) continue;
    taken.add(at);
    const lead = groups.find((g) => g.item.kind === c.item.kind && same(g, c));
    if (!lead) { groups.push(c); continue; }
    const named = new Set([lead.item.source, ...(lead.item.also ?? []).map((a) => a.source)]);
    const more = [{ source: c.item.source, url: c.item.url }, ...(c.item.also ?? [])].filter((a) => !named.has(a.source) && named.add(a.source));
    if (c.item.image && !lead.item.image) lead.item.image = c.item.image;
    if (more.length) lead.item.also = [...(lead.item.also ?? []), ...more];
  }
  return groups.map((g) => g.item).sort((a, b) => b.date.localeCompare(a.date)).slice(0, max);
}
