import { useEffect, useState } from 'preact/hooks';
import { liveGoalies, processGame, toGame } from '../../scripts/lib/del.mjs';
import { gamePath, type GameFile, type Shot } from './game';
import { time } from './format';
import { phase, type Now } from './phase';
import type { League, Match } from './types';

/*
 * Laufende DEL-Spiele direkt aus den Spieldaten der Liga. Der Browser darf sie lesen, wenn er seine Herkunft mitschickt.
 * Alles andere (Werte nach dem Spiel, Summen) kommt aus dem Datenlauf.
 */
const BASE: string = import.meta.env.VITE_DATA_URL || './data';
const SRC = 'https://s3.dualstack.eu-west-1.amazonaws.com/de.hokejovyzapis.cz';
const EVERY = 30e3;

interface Feed { now: Now; file?: GameFile; shots?: Shot[] }
type Ids = { scale: number | null; ids: Record<string, [number, number, number]> };

/* Eine Abfrage braucht viele Dateien. Damit ein einzelner Aussetzer sie nicht verwirft, gibt es einen zweiten Versuch. */
const raw = async (path: string, again = true): Promise<any> => {
  const r = await fetch(`${SRC}/${path}.json`, { cache: 'no-cache', signal: AbortSignal.timeout(15e3) }).catch(() => null);
  if (r?.ok) return r.json();
  if (again && (!r || r.status >= 500)) return new Promise((ok) => setTimeout(ok, 800)).then(() => raw(path, false));
  throw new Error(`${path}: ${r?.status ?? 'keine Antwort'}`);
};
let ids: Promise<Ids> | null = null;
const known = () => (ids ??= fetch(`${BASE}/live/del.json?t=${Math.floor(Date.now() / 36e5)}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).catch((e) => { ids = null; throw e; }));

async function load(league: League, m: Match, full: boolean): Promise<Feed | null> {
  const list = await known();
  const hit = list.ids[gamePath(league, m).split('/')[2]];
  if (!hit) return null;
  const [id, home, guest] = hit;
  const [viz, events, header] = await Promise.all([raw(`visualization/shots/${id}`), raw(`matches/${id}/period-events`), raw(`matches/${id}/game-header`)]);
  const shots = viz.match?.shots ?? [];
  const now = phase(events, header, shots);
  if (!full || !now.text) return { now };
  const [hp, gp, ht, gt, shifts] = await Promise.all([
    raw(`matches/${id}/team-stats/${home}`), raw(`matches/${id}/team-stats/${guest}`), raw(`match-detail/team-stats/${id}/${home}`), raw(`match-detail/team-stats/${id}/${guest}`),
    now.over ? raw(`matches/${id}/shiftsSC`).catch(() => null) : null,
  ]);
  const match = { home: { id: home }, guest: { id: guest }, results: header.results };
  const game = { match, shots, events, header, shifts, goalies: liveGoalies({ shots, events, home, clock: now.clock }), home: { players: hp, team: ht }, guest: { players: gp, team: gt } };
  const r = processGame(game);
  const file = toGame(game, r, list.scale);
  return { now, shots: r.course.shots, file: now.over ? file : { ...file, minute: Math.ceil(now.clock / 60) } };
}

/** Die einzelnen Schüsse eines beendeten Spiels. Sie liegen nicht bei uns, sondern kommen jedes Mal aus der Quelle. */
export function useShots(league: League, m: Match | undefined, on: boolean): Shot[] | null {
  const key = on && league.key === 'del' && m ? m.id : null;
  const [got, setGot] = useState<{ key: string; shots: Shot[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let open = true;
    (async () => {
      const hit = (await known()).ids[gamePath(league, m!).split('/')[2]];
      if (!hit) return;
      const [id, home, guest] = hit;
      const [viz, events, header] = await Promise.all([raw(`visualization/shots/${id}`), raw(`matches/${id}/period-events`), raw(`matches/${id}/game-header`)]);
      const none = { players: [], team: {} };
      const r = processGame({ match: { home: { id: home }, guest: { id: guest }, results: header.results }, shots: viz.match.shots, events, header, shifts: null, goalies: [], home: none, guest: none });
      if (open) setGot({ key, shots: r.course.shots });
    })().catch(() => {});
    return () => { open = false; };
  }, [key]);
  return got && got.key === key ? got.shots : null;
}

const seen = new Map<string, Feed>();
/** Stand eines laufenden Spiels, alle 30 Sekunden neu. `full` lädt auch die Statistiken. */
export function useLive(league: League | undefined, m: Match | undefined, { full = false, on = m?.status === 'live' } = {}): Feed | null {
  const key = on && league?.key === 'del' && m ? m.id : null;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!key) return;
    let open = true, timer = 0, busy = false;
    const run = async () => {
      clearTimeout(timer);
      if (busy || !open) return;
      if (!document.hidden) {
        busy = true;
        const feed = await load(league!, m!, full).catch(() => null); // nächster Versuch beim nächsten Mal
        busy = false;
        if (!open) return;
        if (feed) { seen.set(key, { file: seen.get(key)?.file, ...feed }); tick((n) => n + 1); }
        if (feed?.now.over) return;
      }
      timer = window.setTimeout(run, EVERY);
    };
    const wake = () => { if (!document.hidden && !seen.get(key)?.now.over) run(); };
    run();
    document.addEventListener('visibilitychange', wake);
    return () => { open = false; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
  }, [key, full]);
  return key ? seen.get(key) ?? null : null;
}

/** Das Spiel mit dem neueren der beiden Stände. */
export function withLive(m: Match, now?: Now): Match {
  if (!now?.text) return m;
  const [hs, as] = now.score;
  if (now.over) return { ...m, status: 'final', hs, as, decided: now.decided };
  return hs + as > (m.hs ?? 0) + (m.as ?? 0) ? { ...m, hs, as } : m;
}

/** Was in der Pause unter „2. Pause“ steht. */
export const resumes = ({ until, next }: NonNullable<Now['pause']>) => next ?? (!until ? null : Date.parse(until) > Date.now() ? `weiter gegen ${time(until)}` : 'gleich geht es weiter');
