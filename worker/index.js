/**
 * Zwischenstelle für die sofortige News-Suche. Der Browser darf die meisten Medien nicht direkt abfragen.
 * GET /<kürzel>/<platz> liefert die Quelle an diesem Platz aus sources/<kürzel>.json. Andere Adressen gehen nicht.
 * Jede Quelle wird für alle Nutzer zusammen höchstens einmal pro Minute abgefragt.
 */
import { DurableObject } from 'cloudflare:workers';

const DATA = 'https://raw.githubusercontent.com/chrmx60/SportReader/data/sources/';
const ORIGINS = ['https://chrmx60.github.io', 'http://localhost:4173', 'http://localhost:5173'];
const MINUTE = 60e3;
const LIMIT = { bing: 30, other: 90 }; // neue Abfragen pro Minute, alle Nutzer zusammen
const MAX = 3e6;

const load = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'SportReader/1.0', 'Accept-Language': 'de' }, signal: AbortSignal.timeout(15e3) });
  if (!res.ok || Number(res.headers.get('content-length')) > MAX) throw new Error(`${res.status}`);
  const body = await res.text();
  if (body.length > MAX) throw new Error('zu groß');
  return body;
};

/** Es gibt genau eine Instanz, deshalb gilt die Begrenzung weltweit. */
export class Gate extends DurableObject {
  lists = new Map();
  pages = new Map();
  recent = { bing: [], other: [] };

  async list(slug) {
    const hit = this.lists.get(slug);
    if (hit && Date.now() - hit.at < 10 * MINUTE) return hit.list;
    const list = load(`${DATA}${slug}.json`).then((t) => JSON.parse(t).sources, () => null);
    if (this.lists.size > 200) this.lists.clear();
    this.lists.set(slug, { at: Date.now(), list });
    return list;
  }

  async page(slug, i) {
    const source = (await this.list(slug))?.[i];
    if (!source) return { status: 404 };
    const now = Date.now();
    for (const [url, p] of this.pages) if (now - p.at > 10 * MINUTE) this.pages.delete(url);
    let page = this.pages.get(source.url);
    if (!page || now - page.at >= MINUTE) {
      const kind = source.bing ? 'bing' : 'other';
      this.recent[kind] = this.recent[kind].filter((t) => now - t < MINUTE);
      if (this.recent[kind].length >= LIMIT[kind]) return page ? this.answer(page) : { status: 429 };
      this.recent[kind].push(now);
      const before = page?.body;
      page = { at: now };
      page.body = load(source.url).catch((e) => { page.error = e.message.slice(0, 100); return before ?? null; });
      this.pages.set(source.url, page);
    }
    return this.answer(page);
  }

  async answer(page) {
    const body = await page.body;
    return body == null ? { status: 502, error: page.error } : { status: 200, body };
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
      Vary: 'Origin',
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    };
    const [, slug, i] = new URL(request.url).pathname.match(/^\/([a-z0-9-]{1,60})\/(\d{1,2})$/) ?? [];
    if (request.method !== 'GET' || !slug) return new Response(null, { status: 404, headers });
    const { status, body, error } = await env.GATE.get(env.GATE.idFromName('gate')).page(slug, Number(i));
    if (error) headers['X-Grund'] = encodeURIComponent(error); // warum die Quelle nicht antwortet
    return new Response(body ?? null, { status, headers });
  },
};
