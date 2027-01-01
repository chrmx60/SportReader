import { get, sleep } from './http.mjs';

export const bingUrl = ({ q, order, lang }) => {
  const p = new URLSearchParams({ q, format: 'rss', setlang: lang ?? 'de', cc: lang === 'en' ? 'us' : 'de' });
  if (order !== 'best') p.set('qft', 'sortbydate="1"');
  return `https://www.bing.com/news/search?${p}`;
};

/** Bing antwortet unter Last mit einer leeren Seite statt mit einem Fehler. */
export async function bingText(url) {
  for (let i = 0; i < 3; i++) {
    const body = await get(url, { as: 'text', tries: 2 });
    if (body.includes('<rss')) return body;
    await sleep(4000 * (i + 1));
  }
  throw new Error('leere Antwort');
}
