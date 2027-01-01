/* Zuletzt Geöffnetes aus der Suche, nur auf diesem Gerät. */
export interface Recent { href: string; name: string; what?: string; /** Kürzel für das Logo */ logo?: string }

export function recent(): Recent[] {
  try { const list = JSON.parse(localStorage.getItem('recent') ?? '[]'); return Array.isArray(list) ? list : []; } catch { return []; }
}
export function remember(r: Recent) {
  try { localStorage.setItem('recent', JSON.stringify([r, ...recent().filter((x) => x.href !== r.href)].slice(0, 5))); } catch { /* privater Modus */ }
}
