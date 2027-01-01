import { useEffect, useState } from 'preact/hooks';
import { flushSync } from 'preact/compat';

/*
 * #/                     Startseite
 * #/suche, #/suche/del   Nachschlagen
 * #/spieler/<id>         Spielerprofil
 * #/fakten/<id>          Kader und Steckbrief, id = unser Kürzel oder Wikidata-Nummer
 * #/<verein>/<bereich>   Verein
 */
export const TAB_IDS = ['aktuell', 'spiele', 'tabelle', 'news', 'statistik'] as const;
export type Tab = (typeof TAB_IDS)[number];
export type Route =
  | { name: 'home' }
  | { name: 'search'; league?: string }
  | { name: 'player'; id: string }
  | { name: 'facts'; id: string }
  | { name: 'game'; slug: string; id: string }
  | { name: 'team'; slug: string; tab: Tab };

export function parse(hash: string): Route {
  const [a, b, c] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (!a) return { name: 'home' };
  if (a === 'suche') return { name: 'search', league: b || undefined };
  if (a === 'spieler' && b) return { name: 'player', id: b };
  if (a === 'fakten' && b) return { name: 'facts', id: b };
  // Adressen der ersten Fassung (#tabelle) führen zur Startseite.
  if (!hash.startsWith('#/')) return { name: 'home' };
  if (b === 'spiel' && c) return { name: 'game', slug: a, id: c };
  return { name: 'team', slug: a, tab: TAB_IDS.includes(b as Tab) ? (b as Tab) : 'aktuell' };
}
export const gameUrl = (slug: string, id: string) => `#/${slug}/spiel/${id}`;
export const teamUrl = (slug: string, tab: Tab = 'aktuell') => `#/${slug}/${tab}`;

const scroll = new Map<string, number>();
let here = location.hash;
let depth = 0; // Schritte innerhalb der App, damit „Zurück“ nie aus ihr herausführt
let pops = false;

/** Zur vorigen Ansicht. Wer über einen Link direkt hier gelandet ist, kommt zur Startseite. */
export function back() {
  if (depth > 0) history.back();
  else { pops = true; location.hash = '#/'; }
}

const morph = (slug: string, on: boolean) =>
  document.querySelector(`[data-club="${CSS.escape(slug)}"]`)?.classList.toggle('morph', on);

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const remember = () => scroll.set(here, scrollY);
    const index = () => (history.state?.i as number | undefined);
    if (index() == null) history.replaceState({ i: 0 }, '');

    const go = (e: PopStateEvent) => {
      const from = parse(here);
      const to = parse(location.hash);
      const known = index();
      const backwards = pops || (known != null && known < depth);
      if (known == null) { depth = pops ? 0 : depth + 1; history.replaceState({ i: depth }, ''); } else depth = known;
      pops = false;
      here = location.hash;
      const sameTeam = from.name === 'team' && to.name === 'team' && from.slug === to.slug;
      const apply = () => {
        flushSync(() => setRoute(to));
        scrollTo(0, backwards || sameTeam ? (scroll.get(here) ?? 0) : 0);
      };
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches || (e as any).hasUAVisualTransition;
      if (!document.startViewTransition || still) return apply();

      document.documentElement.dataset.nav = sameTeam ? 'tab' : backwards ? 'pop' : 'push';
      const opening = from.name === 'home' && to.name === 'team' ? to.slug : null;
      const closing = from.name === 'team' && to.name === 'home' ? from.slug : null;
      if (opening) morph(opening, true);
      const t = document.startViewTransition(() => {
        apply();
        if (closing) morph(closing, true);
      });
      t.ready.catch(() => {}); // abgebrochen, z. B. beim Drehen des Geräts
      t.finished.catch(() => {}).finally(() => { if (closing) morph(closing, false); });
    };
    addEventListener('popstate', go);
    addEventListener('scroll', remember, { passive: true });
    return () => { removeEventListener('popstate', go); removeEventListener('scroll', remember); };
  }, []);
  return route;
}
