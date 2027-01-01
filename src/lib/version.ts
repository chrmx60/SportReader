/*
 * Auf dem Homebildschirm bleibt die App oft tagelang geöffnet und liest dann neue Daten mit altem Programm.
 * Deshalb beim Zurückkehren nachsehen, ob eine neue Fassung online ist, und sie gleich laden.
 */
const script = (html: string) => html.match(/assets\/index-[\w-]+\.js/)?.[0];
const own = import.meta.env.PROD ? script(document.documentElement.outerHTML) : undefined;
let waiting = false;

/** now: sofort neu laden. Sonst beim nächsten Seitenwechsel, damit beim Lesen nichts springt. Ergebnis: Lädt die App gerade neu? */
export async function update(now: boolean): Promise<boolean> {
  if (!own) return false;
  try {
    const res = await fetch(location.pathname, { cache: 'reload', signal: AbortSignal.timeout(4000) });
    const online = res.ok ? script(await res.text()) : undefined;
    // Jede Fassung nur einmal versuchen, falls ein Zwischenspeicher noch die alte liefert
    if (!online || online === own || sessionStorage.getItem('version') === online) return false;
    const load = () => { sessionStorage.setItem('version', online); location.reload(); };
    if (now) { load(); return true; }
    if (!waiting) { waiting = true; addEventListener('hashchange', load, { once: true }); }
  } catch { /* ohne Netz weiter mit der vorhandenen Fassung */ }
  return false;
}
