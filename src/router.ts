import { useEffect, useState } from 'preact/hooks';
import { flushSync } from 'preact/compat';

/*
 * #/                     Startseite
 * #/sportart/<name>      alle Wettbewerbe einer Sportart
 * #/liga/<kürzel>/<bereich>      Liga, Bereiche wie beim Verein
 * #/spieler/<id>         Spielerprofil
 * #/sportler/<kürzel>    Einzelsportler, Kürzel wie atp--jannik-sinner
 * #/fakten/<id>          Kader und Steckbrief, id = unser Kürzel oder Wikidata-Nummer
 * #/<verein>/kader         Unterseiten im Verein: Kopf und Tabs bleiben stehen
 * #/<verein>/spieler/<id>  optional mit Jahr einer früheren Saison dahinter
 * #/<verein>/spiel/<id>
 * #/<verein>/<bereich>   Verein
 * #/sport/<kürzel>/<bereich>     Sportart ohne Vereine
 * #/sport/<kürzel>/termin/<id>   Rennen oder Turnier, Unterseite wie oben
 */
export const TAB_IDS = ['aktuell', 'spiele', 'tabelle', 'news', 'statistik'] as const;
export type Tab = (typeof TAB_IDS)[number];
export const SUB_IDS = ['kader', 'spieler', 'spiel'] as const;
export type Sub = (typeof SUB_IDS)[number];
export const SPORT_TABS = ['aktuell', 'kalender', 'wertung', 'news'] as const;
export type SportTab = (typeof SPORT_TABS)[number];
export type Route =
  | { name: 'home' }
  | { name: 'discipline'; id: string }
  | { name: 'league'; slug: string; tab: Tab; sub?: undefined }
  | { name: 'player'; id: string }
  | { name: 'facts'; id: string }
  | { name: 'athlete'; id: string }
  | { name: 'sport'; slug: string; tab?: SportTab; sub?: 'termin'; id?: string }
  | { name: 'team'; slug: string; tab?: Tab; sub?: Sub; id?: string; more?: string };

export function parse(hash: string): Route {
  const [a, b, c, d] = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  if (!a) return { name: 'home' };
  // Frühere Adresse der Suche, die jetzt auf der Startseite steht.
  if (a === 'suche') return b && b !== 'weitere' ? { name: 'league', slug: b, tab: 'aktuell' } : { name: 'home' };
  if (a === 'sportart' && b) return { name: 'discipline', id: b };
  if (a === 'liga' && b) return { name: 'league', slug: b, tab: TAB_IDS.includes(c as Tab) ? (c as Tab) : 'aktuell' };
  if (a === 'spieler' && b) return { name: 'player', id: b };
  if (a === 'sportler' && b) return { name: 'athlete', id: b };
  if (a === 'fakten' && b) return { name: 'facts', id: b };
  // Adressen der ersten Fassung (#tabelle) führen zur Startseite.
  if (!hash.startsWith('#/')) return { name: 'home' };
  if (a === 'sport') {
    if (!b) return { name: 'home' };
    if (c === 'termin' && d) return { name: 'sport', slug: b, sub: 'termin', id: d };
    return { name: 'sport', slug: b, tab: SPORT_TABS.includes(c as SportTab) ? (c as SportTab) : 'aktuell' };
  }
  if (SUB_IDS.includes(b as Sub)) return { name: 'team', slug: a, sub: b as Sub, id: c, more: d };
  return { name: 'team', slug: a, tab: TAB_IDS.includes(b as Tab) ? (b as Tab) : 'aktuell' };
}
export const teamUrl = (slug: string, tab: Tab | 'kader' = 'aktuell') => `#/${slug}/${tab}`;
export const leagueUrl = (key: string, tab: Tab = 'aktuell') => `#/liga/${key}/${tab}`;
export const sportUrl = (slug: string, tab: SportTab = 'aktuell') => `#/sport/${slug}/${tab}`;
export const eventUrl = (slug: string, id: string) => `#/sport/${slug}/termin/${encodeURIComponent(id)}`;
export const athleteUrl = (slug: string) => `#/sportler/${slug}`;
export const gameUrl = (slug: string, id: string) => `#/${slug}/spiel/${id}`;
export const playerUrl = (slug: string, id: string, year?: string | number) => `#/${slug}/spieler/${encodeURIComponent(id)}${year ? `/${year}` : ''}`;

const scroll = new Map<string, number>();
let here = location.hash;
let depth = 0; // Schritte innerhalb der App, damit „Zurück“ nie aus ihr herausführt
let pops = false;
let root = 0; // Schritt, in dem der aktuelle Verein oder die Sportart geöffnet wurde. Unterseiten liegen darüber.
let then: string | null = null;

/** Adresse ohne neuen Verlaufsschritt wechseln, etwa für Tabs und Umleitungen. */
export function replace(url: string) {
  history.replaceState(history.state, '', url);
  dispatchEvent(new PopStateEvent('popstate'));
}
/** Tabs ersetzen den Verlaufseintrag: „Zurück“ führt aus dem Verein, nicht durch alle Tabs. */
export function switchTab(url: string) {
  if (depth === root) return replace(url);
  then = url;
  history.go(root - depth);
}

/** Zur vorigen Ansicht. Wer über einen Link direkt hier gelandet ist, kommt zur Startseite. */
export function back() {
  if (depth > 0) history.back();
  else { pops = true; location.hash = '#/'; }
}

const cardOf = (slug: string) => document.querySelector(`[data-club="${CSS.escape(slug)}"]`);
const morph = (slug: string, on: boolean) => cardOf(slug)?.classList.toggle('morph', on);

/** Was Kopf und Tabbar hat: ein Verein, eine Liga oder eine Sportart. */
const placeOf = (r: Route) => (r.name === 'team' || r.name === 'league' || r.name === 'sport' ? r : null);

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const remember = () => scroll.set(here, scrollY);
    const index = () => (history.state?.i as number | undefined);
    if (index() == null) history.replaceState({ i: 0, root: 0 }, '');
    else { depth = index()!; root = history.state.root ?? depth; }

    const go = (e: PopStateEvent) => {
      if (then) { history.replaceState(history.state, '', then); then = null; }
      const from = parse(here);
      const to = parse(location.hash);
      const known = index();
      const replaced = known != null && known === depth;
      const backwards = pops || (known != null && known < depth);
      const [out, into] = [placeOf(from), placeOf(to)];
      const same = !!out && !!into && out.name === into.name && out.slug === into.slug;
      if (known == null) depth = pops ? 0 : depth + 1;
      else depth = known;
      root = known != null && !replaced ? (history.state.root ?? depth) : same ? root : depth;
      history.replaceState({ i: depth, root }, '');
      pops = false;
      here = location.hash;
      const y = backwards ? (scroll.get(here) ?? 0) : 0;
      const apply = async () => {
        flushSync(() => setRoute(to));
        scrollTo(0, y);
        // Inhalte aus dem Zwischenspeicher brauchen einen Moment, bis die alte Stelle wieder da ist.
        for (let n = 0; n < 15 && y > document.documentElement.scrollHeight - innerHeight; n++) await new Promise((r) => setTimeout(r, 16));
        if (y) scrollTo(0, y);
      };
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches || (e as any).hasUAVisualTransition;
      if (!document.startViewTransition || still) { apply(); return; }

      const opening = from.name === 'home' && into && cardOf(into.slug) ? into.slug : null;
      const closing = out && to.name === 'home' ? out.slug : null;
      const tabs = same && !out.sub && !into.sub;
      document.documentElement.dataset.nav = opening ? 'open' : closing ? 'close' : tabs ? 'tab' : replaced ? 'swap' : backwards ? 'pop' : 'push';
      if (opening) morph(opening, true);
      const t = document.startViewTransition(async () => {
        await apply();
        // Ohne Karte, etwa bei offener Suche, schiebt sich die Ansicht einfach weg.
        if (closing && !cardOf(closing)) document.documentElement.dataset.nav = 'pop';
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
