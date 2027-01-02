/**
 * Mitteilungen aufs Gerät: Tore, Endergebnisse und News. Ein Zeitplan weckt den Dienst jede Minute.
 * Spielplan, Endstände und News kommen aus push.json vom Datenlauf, laufende Spiele direkt von der Quelle.
 * POST / meldet ein Gerät an, ändert es oder meldet es ab (off). GET /key liefert den öffentlichen Schlüssel, GET /status den Zustand.
 * Hochladen: README, Abschnitt „Mitteilungen“.
 */
import { DurableObject } from 'cloudflare:workers';
import { fromSportsDb } from '../../scripts/lib/sportsdb.mjs';
import { fromOpenLiga } from '../../src/lib/openliga.ts';
import { awake, due, freshNews, gameNote, newsNote, readDevice, step } from './core.js';
import { authorize, newKeys, seal } from './webpush.js';

const DATA = 'https://raw.githubusercontent.com/chrmx60/SportReader/data/push.json';
const APP = 'https://chrmx60.github.io/SportReader/';
const ORIGINS = ['https://chrmx60.github.io', 'http://localhost:4173', 'http://localhost:5173'];
const MAX_DEVICES = 500;
const BATCH = 40; // im kostenlosen Tarif gehen 50 Anfragen je Aufruf

const json = async (url, headers) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'SportReader/1.0', ...headers }, signal: AbortSignal.timeout(15e3) });
  if (res.status === 304) return null;
  if (!res.ok) throw new Error(`${res.status} ${new URL(url).hostname}`);
  return { body: await res.json(), etag: res.headers.get('etag') };
};
const ask = async (m, now) => {
  const id = m.id.slice(1);
  if (m.id.startsWith('o')) return fromOpenLiga((await json(`https://api.openligadb.de/getmatchdata/${id}`)).body, now);
  const e = (await json(`https://www.thesportsdb.com/api/v1/json/123/lookupevent.php?id=${id}`)).body.events?.[0];
  return e && fromSportsDb(e, now);
};

/** Es gibt genau eine Instanz. Der private Schlüssel entsteht hier und verlässt sie nie. */
export class Push extends DurableObject {
  tokens = new Map();
  busy = false;

  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.kv = ctx.storage.kv;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS devices (endpoint TEXT PRIMARY KEY, p256dh TEXT, auth TEXT, slugs TEXT, goals INT, results INT, news INT, at INT);
      CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, endpoint TEXT, body TEXT, topic TEXT, due INT, until INT, tries INT DEFAULT 0);`);
    ctx.blockConcurrencyWhile(async () => {
      this.keys = this.kv.get('keys');
      if (!this.keys) this.kv.put('keys', this.keys = await newKeys());
    });
  }

  key() { return this.keys.publicKey; }
  status() {
    const count = (t) => this.sql.exec(`SELECT count(*) AS n FROM ${t}`).one().n;
    return { devices: count('devices'), waiting: count('outbox'), ...this.kv.get('status'), sendError: this.kv.get('sendError') };
  }
  devices() { return this.sql.exec('SELECT * FROM devices').toArray().map((d) => ({ ...d, slugs: JSON.parse(d.slugs) })); }

  async register(text) {
    const d = readDevice(text);
    if (!d) return 400;
    const known = this.sql.exec('SELECT 1 FROM devices WHERE endpoint = ?', d.endpoint).toArray().length > 0;
    if (d.off) { this.forget(d.endpoint); return 200; }
    if (!known && this.sql.exec('SELECT count(*) AS n FROM devices').one().n >= MAX_DEVICES) return 503;
    this.sql.exec('INSERT OR REPLACE INTO devices VALUES (?, ?, ?, ?, ?, ?, ?, ?)', d.endpoint, d.p256dh, d.auth, JSON.stringify(d.slugs), +d.goals, +d.results, +d.news, Date.now());
    // Die erste Mitteilung zeigt, dass der ganze Weg funktioniert.
    if (!known) { this.queue(d, { title: 'SportReader', body: 'Mitteilungen sind eingeschaltet.', url: '#/', ttl: 3600 }); await this.ctx.storage.setAlarm(Date.now()); }
    return 200;
  }
  forget(endpoint) {
    this.sql.exec('DELETE FROM devices WHERE endpoint = ?', endpoint);
    this.sql.exec('DELETE FROM outbox WHERE endpoint = ?', endpoint);
  }
  queue(device, { ttl, ...note }) {
    this.sql.exec('INSERT INTO outbox (endpoint, body, topic, due, until) VALUES (?, ?, ?, ?, ?)', device.endpoint, JSON.stringify(note), note.tag ?? null, Date.now(), Date.now() + ttl * 1000);
  }

  async tick() {
    if (this.busy) return;
    this.busy = true;
    const now = Date.now();
    const status = { ...this.kv.get('status'), tick: new Date(now).toISOString() };
    try {
      const old = this.kv.get('data');
      const got = await json(DATA, old?.etag ? { 'If-None-Match': old.etag } : undefined).catch((e) => { status.error = `${status.tick} ${e.message}`; return null; });
      const data = got ? { etag: got.etag, ...got.body } : old;
      if (!data) return;
      status.data = data.updatedAt;
      const states = this.kv.get('states') ?? {};
      const devices = this.devices();
      const watched = new Set(devices.filter((d) => d.goals || d.results).flatMap((d) => d.slugs));
      const byId = new Map(data.matches.map((m) => [m.id, m]));

      // Neue Spiele merken, Endstände aus dem Datenlauf übernehmen. Dessen Zwischenstände sind älter als die eigenen.
      const found = got ? data.matches.filter((m) => !states[m.id] || m.status === 'final') : [];
      const live = await Promise.all(due(data.matches, states, watched, now).map((m) => ask(m, now).then((x) => x && { ...x, id: m.id, utc: m.utc }, (e) => { status.error = `${status.tick} ${e.message}`; })));

      // Ab hier ohne Warten: Stand und Mitteilungen werden zusammen gespeichert oder gar nicht.
      let changed = false;
      for (const m of [...found, ...live.filter(Boolean)]) {
        const { state, event } = step(states[m.id], m, now);
        if (String(state) === String(states[m.id])) continue;
        states[m.id] = state;
        changed = true;
        if (event) for (const d of devices) { const note = gameNote(d, byId.get(m.id), m, event); if (note) this.queue(d, note); }
      }
      if (got) {
        for (const id in states) if (!byId.has(id)) { delete states[id]; changed = true; }
        this.kv.put('data', data);
      }
      if (changed) this.kv.put('states', states);

      if (awake(now) && this.kv.get('newsAt') !== data.updatedAt) {
        const { seen, fresh } = freshNews(this.kv.get('seen') ?? {}, data.news, now);
        for (const d of devices) if (d.news) for (const slug of d.slugs) if (fresh.has(slug)) this.queue(d, newsNote(slug, data.names[slug], fresh.get(slug)));
        this.kv.put('seen', seen);
        this.kv.put('newsAt', data.updatedAt);
      }
      if (this.sql.exec('SELECT 1 FROM outbox LIMIT 1').toArray().length) await this.ctx.storage.setAlarm(now);
    } finally {
      this.kv.put('status', status);
      this.busy = false;
    }
  }

  /** Mitteilungen verschicken, in Gruppen. Was scheitert, kommt später noch einmal dran, bis es veraltet ist. */
  async alarm() {
    const now = Date.now();
    this.sql.exec('DELETE FROM outbox WHERE until < ? OR tries > 5', now);
    const rows = this.sql.exec('SELECT o.*, d.p256dh, d.auth FROM outbox o JOIN devices d USING (endpoint) WHERE o.due <= ? ORDER BY o.id LIMIT ?', now, BATCH).toArray();
    await Promise.all(rows.map((r) => this.send(r, now)));
    const next = this.sql.exec('SELECT min(due) AS at FROM outbox').one().at;
    if (next != null) await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }
  async send(r, now) {
    let status = 0;
    try {
      const origin = new URL(r.endpoint).origin;
      let token = this.tokens.get(origin);
      if (!token || now - token.at > 6 * 36e5) this.tokens.set(origin, token = { at: now, value: await authorize(r.endpoint, this.keys, APP, now) });
      const headers = { Authorization: token.value, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(Math.ceil((r.until - now) / 1000)), Urgency: 'high' };
      if (r.topic) headers.Topic = r.topic.replace(/[^\w-]/g, '').slice(-32);
      const res = await fetch(r.endpoint, { method: 'POST', headers, body: await seal(r.body, r), signal: AbortSignal.timeout(15e3) });
      status = res.status;
      if (!res.ok) this.note(`${status} ${new URL(origin).hostname} ${(await res.text()).slice(0, 120)}`);
    } catch (e) { this.note(e.message); }
    if (status === 404 || status === 410) this.forget(r.endpoint); // App gelöscht oder Mitteilungen entzogen
    else if (!status || status === 429 || status >= 500) this.sql.exec('UPDATE outbox SET tries = tries + 1, due = ? WHERE id = ?', now + 20e3 * 2 ** r.tries, r.id);
    else this.sql.exec('DELETE FROM outbox WHERE id = ?', r.id);
  }
  note(text) { this.kv.put('sendError', `${new Date().toISOString()} ${text}`); }
}

const push = (env) => env.PUSH.get(env.PUSH.idFromName('push'));
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const headers = { 'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0], Vary: 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' && pathname === '/key') return Response.json({ key: await push(env).key() }, { headers });
    if (request.method === 'GET' && pathname === '/status') return Response.json(await push(env).status(), { headers });
    if (request.method !== 'POST' || pathname !== '/') return new Response(null, { status: 404, headers });
    if (!ORIGINS.includes(origin) || Number(request.headers.get('content-length')) > 8000) return new Response(null, { status: 403, headers });
    const text = await request.text();
    return new Response(null, { status: text.length > 8000 ? 413 : await push(env).register(text), headers });
  },
  async scheduled(_, env) { await push(env).tick(); },
};
