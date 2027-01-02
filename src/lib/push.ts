/* Mitteilungen auf dem Gerät: Tore, Endergebnisse und News zu den Favoriten. Verschickt werden sie von worker/push. */
const SERVER: string = import.meta.env.VITE_PUSH_URL ?? 'https://sportreader-push.sportreader.workers.dev';

export const KINDS = { goals: 'Tore', results: 'Endergebnisse', news: 'News' } as const;
export type Kind = keyof typeof KINDS;
/** `off`: Vereine, die nichts melden sollen */
export interface Wishes { goals: boolean; results: boolean; news: boolean; off: string[] }

const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
/** install: Auf iPhone und iPad geht es nur in der App auf dem Home-Bildschirm. */
export const pushState = (): 'ok' | 'install' | 'blocked' | 'unsupported' => (!able ? (apple ? 'install' : 'unsupported') : Notification.permission === 'denied' ? 'blocked' : 'ok');

const read = <T>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privater Modus */ } };

/** null: nie eingeschaltet */
export const wishes = (): Wishes | null => read<Wishes>('push');

let serverKey: Promise<string> | undefined;
const getKey = () => (serverKey ??= fetch(`${SERVER}/key`, { signal: AbortSignal.timeout(12e3) }).then(async (r) => { if (!r.ok) throw new Error(`${r.status}`); return (await r.json()).key as string; }).catch((e) => { serverKey = undefined; throw e; }));
const same = (buffer: ArrayBuffer | null | undefined, key: string) => !!buffer && btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
const post = async (body: unknown) => {
  const res = await fetch(SERVER, { method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(12e3) });
  if (!res.ok) throw new Error(`${res.status}`);
};

async function send(followed: string[]) {
  const w = wishes();
  if (!w || !able) return;
  const { pushManager } = await navigator.serviceWorker.ready;
  let sub = await pushManager.getSubscription();
  if (!w.goals && !w.results && !w.news) {
    if (sub) { await post({ endpoint: sub.endpoint, off: true }); await sub.unsubscribe(); }
    write('push-sent', null);
    return;
  }
  if (Notification.permission !== 'granted') return;
  const key = await getKey();
  if (sub && !same(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
  sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = sub.toJSON();
  const body = { endpoint, keys, slugs: followed.filter((s) => !w.off.includes(s)), goals: w.goals, results: w.results, news: w.news };
  // Täglich auffrischen, sonst nur bei Änderungen
  const mark = `${new Date().toDateString()} ${JSON.stringify(body)}`;
  if (read('push-sent') === mark) return;
  await post(body);
  write('push-sent', mark);
}

/** Immer nur einer nach dem anderen, damit der letzte Stand gewinnt. */
let queue: Promise<unknown> = Promise.resolve();
const inLine = (followed: string[]) => { const run = queue.then(() => send(followed)); queue = run.catch(() => {}); return run; };

let timer: ReturnType<typeof setTimeout> | undefined;
/** Auswahl beim Dienst nachziehen, nach dem Start und wenn sich die Favoriten ändern. */
export function syncPush(followed: string[]) {
  if (!able || !wishes()) return;
  clearTimeout(timer);
  timer = setTimeout(() => void inLine(followed).catch(() => {}), 1500);
}

/** Wünsche speichern und anmelden. Nur aus einem Tipp heraus aufrufen, sonst fragt iOS nicht nach der Erlaubnis. Wirft, wenn der Dienst nicht antwortet. */
export async function setWishes(next: Wishes, followed: string[]): Promise<void> {
  const on = next.goals || next.results || next.news;
  if (on && Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return;
  const before = wishes();
  write('push', next);
  clearTimeout(timer);
  try { await inLine(followed); } catch (e) { write('push', before); throw e; }
}

/** Tipp auf eine Mitteilung öffnet die passende Stelle, auch wenn die App schon läuft. */
export function watchNotes() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (typeof e.data?.open === 'string' && e.data.open.startsWith('#/')) location.hash = e.data.open; });
}
