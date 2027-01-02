/* push.json: was der Dienst für Mitteilungen (worker/push) braucht, klein genug für einen Abruf jede Minute. */
import { createHash } from 'node:crypto';

const HOUR = 36e5;
const id = (url) => createHash('sha1').update(url.replace(/^https?:\/\/(www\.)?/, '').replace(/#.*$/, '')).digest('base64url').slice(0, 8);

/** Spiele von gestern bis übermorgen. `src`: Abfrage für den Spieltag bei TheSportsDB. `goals`: In dieser Sportart zählt jedes Tor einzeln. */
export function pushMatches(leagues, now) {
  const list = new Map();
  for (const l of leagues) {
    const names = new Map(l.teams.map((t) => [t.slug, t.short]));
    for (const m of l.matches) {
      const until = Date.parse(m.utc) - now;
      if (until < -14 * HOUR || until > 48 * HOUR || m.status === 'postponed') continue;
      const src = l.source && m.id.startsWith('s') && m.round ? `id=${l.source.id}&r=${m.round}&s=${l.source.span}` : undefined;
      list.set(m.id, { id: m.id, src, utc: m.utc, h: m.home, a: m.away, hn: names.get(m.home), an: names.get(m.away), sport: l.sport, goals: l.sport === 'football' || l.sport === 'hockey', status: m.status, hs: m.hs, as: m.as, decided: m.decided });
    }
  }
  return [...list.values()].sort((a, b) => a.utc.localeCompare(b.utc));
}

/** Artikel der letzten 14 Stunden, neueste zuerst. `k`: eine Kennung je Medium, das die Meldung hat */
export const pushNews = (items, now) => items
  .filter((i) => i.kind === 'article' && now - Date.parse(i.date) < 14 * HOUR).slice(0, 15)
  .map((i) => ({ t: i.title, s: i.source, k: [i.url, ...(i.also ?? []).map((a) => a.url)].map(id) }));
