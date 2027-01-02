/** Links auf Wunsch in DuckDuckGo statt im Standardbrowser, je Gerät gespeichert. Nur iPhone und iPad, andere Geräte stellen das im System ein. */
export type Browser = 'system' | 'duckduckgo';

export const canChoose = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Diese Dienste haben eigene Apps, die das System öffnet. */
const APPS = /(^|\.)(youtube\.com|youtu\.be|instagram\.com|facebook\.com|tiktok\.com|x\.com|twitter\.com|whatsapp\.com|threads\.net|threads\.com)$/;

export function browser(): Browser {
  try { return canChoose && localStorage.getItem('browser') === 'duckduckgo' ? 'duckduckgo' : 'system'; } catch { return 'system'; }
}
export function choose(b: Browser) {
  try { localStorage.setItem('browser', b); } catch { /* privater Modus */ }
}

/** DuckDuckGo erwartet die Adresse ohne https://, sonst geht der Doppelpunkt beim Öffnen verloren. */
export function quickLink(href: string): string | null {
  const u = new URL(href);
  return /^https?:$/.test(u.protocol) && !APPS.test(u.hostname) ? `ddgQuickLink://${u.href.slice(u.protocol.length + 2)}` : null;
}

export function watchLinks() {
  addEventListener('click', (e) => {
    if (e.defaultPrevented || browser() !== 'duckduckgo') return;
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[target="_blank"]');
    const link = a && quickLink(a.href);
    if (!link) return;
    e.preventDefault();
    location.href = link;
  });
}
