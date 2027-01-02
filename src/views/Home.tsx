import { useDeferredValue } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';
import { browser, canChoose, choose, type Browser } from '../lib/browser';
import { leagueInfo } from '../lib/leagues';
import { seriesOf } from '../lib/series';
import { agenda, isToday } from '../lib/today';
import type { NewsItem } from '../lib/types';
import { asLeague, competitionsOf, teamOf, useStore } from '../store';
import { useFavorites } from '../ui/favorite';
import { Icon } from '../ui/icons';
import { Info, Menu } from '../ui/parts';
import { isAthlete } from '../lib/athletes';
import { AthleteLine } from './athlete/AthleteLine';
import { ClubLines, OtherLine, Today } from './home/Agenda';
import { Favorites } from './home/Favorites';
import { Hero } from './home/Hero';
import { Notes } from './home/Notes';
import { Strip } from './home/Strip';
import './home/home.css';
import { NewsCard } from './News';
import { recent, Recents, Results } from './search/Results';

// Beim Zurückkehren aus einem Treffer steht die Suche noch da.
let last: string | null = null;

/** Die neuesten Meldungen aller Favoriten mit Bild. Keiner verdrängt die anderen. */
function headlines(news: Record<string, { items: NewsItem[] } | null>, slugs: string[]) {
  const seen = new Set<string>();
  const since = Date.now() - 5 * 864e5;
  return slugs.flatMap((slug) => (news[slug]?.items ?? []).filter((i) => i.kind === 'article' && i.image && Date.parse(i.date) > since).slice(0, 6).map((item) => ({ slug, item })))
    .filter(({ item }) => !seen.has(item.url) && seen.add(item.url))
    .sort((a, b) => b.item.date.localeCompare(a.item.date)).slice(0, 10);
}

export function Home() {
  const s = useStore();
  const look = useFavorites();
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState(false);
  const [opener, setOpener] = useState(browser);
  /** null: Suche zu */
  const [query, setQuery] = useState(last);
  const field = useRef<HTMLInputElement>(null);
  const search = (q: string | null) => { last = q; setQuery(q); };
  const q = useDeferredValue(query?.trim() ?? '');
  const open = query != null;

  const clubs = s.followed.filter((x) => !seriesOf(x) && !leagueInfo(x) && teamOf(s, x)).map((slug) => ({ slug, leagues: competitionsOf(s, slug) }));
  const others = s.followed.filter((x) => seriesOf(x) || leagueInfo(x));
  const { main, today, rest } = agenda(clubs, others.map((x) => s.leagues[x] ?? asLeague(s, x)).filter((l) => !!l));
  const waiting = clubs.length > 0 && !clubs.some((c) => c.leagues.length) && !s.error;
  const news = headlines(s.news, s.followed);
  const stars = s.followed.filter(isAthlete);
  const lines = stars.length > 0 || others.length > 0 || [...rest.values()].some((g) => g.length);
  const add = () => { search(query ?? ''); field.current?.focus(); };
  return (
    <main class={`page home${open ? ' searching' : ''}`}>
      <h1 class="sr">{open ? 'Suche' : 'Heute'}</h1>
      {open ? (q ? <Results q={q} /> : recent().length > 0 && <Recents list={recent()} />) : <>
        <Strip />
        <ul class="circles" aria-label="Favoriten">
          {s.followed.map(look).map((f) => f && <li key={f.slug}><a href={f.url} aria-label={f.name} data-club={f.slug}>{f.picture(44)}</a></li>)}
          <li><button type="button" aria-label="Hinzufügen" onClick={add}><Icon name="plus" size={20} /></button></li>
        </ul>
        {!s.followed.length && <button type="button" class="big-button" onClick={add}>Verein hinzufügen</button>}
        {main ? <Hero game={main} /> : waiting && <div class="hero blank" aria-hidden="true" />}
        {today.length > 0 && <Today games={today} title={main && isToday(main.match) ? 'Außerdem heute' : 'Heute'} />}
        {s.followed.length > 0 && (
          <section>
            <div class="section-head"><h2>{others.length || stars.length ? 'Favoriten' : 'Deine Vereine'}</h2><span class="actions"><button type="button" class="icon-button" aria-label="Mitteilungen" onClick={() => setNotes(true)}><Icon name="bell" size={22} /></button><button type="button" class="text-button" onClick={() => setEditing(true)}>Bearbeiten</button></span></div>
            {lines && <div class="list">{s.followed.map((x) => (rest.has(x) ? <ClubLines key={x} slug={x} games={rest.get(x)!} /> : others.includes(x) ? <OtherLine key={x} slug={x} /> : isAthlete(x) ? <AthleteLine key={x} slug={x} /> : null))}</div>}
          </section>
        )}
        {news.length > 0 && <section><h2>News</h2><div class="carousel"><ul>{news.map(({ slug, item }) => <li key={item.url}><NewsCard item={item} logo={look(slug)?.picture(20)} /></li>)}</ul></div></section>}
        <footer class="home-foot">
          {canChoose && <Menu<Browser> label="Links öffnen" value={opener} onChange={(b) => { choose(b); setOpener(b); }} options={[{ value: 'system', label: 'Links normal öffnen' }, { value: 'duckduckgo', label: 'Links in DuckDuckGo öffnen' }]} />}
          <Info title="Quellen">
            <p>Spieldaten von <a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB</a>, lizenziert unter ODbL 1.0, und <a href="https://www.thesportsdb.com" target="_blank" rel="noopener">TheSportsDB</a>.</p>
            <p>Formel 1 von <a href="https://openf1.org" target="_blank" rel="noopener">OpenF1</a>, lizenziert unter CC BY-NC-SA 4.0.</p>
            <p>MotoGP, Wintersport, Tennis und Golf aus <a href="https://de.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0).</p>
            <p>DEL-Statistiken von <a href="https://www.penny-del.org/statistik" target="_blank" rel="noopener">PENNY DEL</a>.</p>
            <p>Kader, Profile und Fakten aus <a href="https://de.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0) und <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0), Fotos der Sportler von <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>.</p>
            <p>Bilder in den News von den genannten Medien und aus der News-Suche von Bing.</p>
            <p>Flaggen von <a href="https://github.com/HatScripts/circle-flags" target="_blank" rel="noopener">circle-flags</a> (MIT).</p>
            <p>Logos gehören den jeweiligen Vereinen und Veranstaltern.</p>
          </Info>
        </footer>
      </>}
      <form class="finder" role="search" onSubmit={(e) => { e.preventDefault(); field.current?.blur(); }}>
        <label><Icon name="search" size={20} />
          <input ref={field} type="search" enterkeyhint="search" placeholder="Verein, Liga oder Sportler" aria-label="Verein, Liga, Sportart oder Sportler suchen" autocomplete="off" autocorrect="off" spellcheck={false}
            value={query ?? ''} onFocus={() => { if (!open) { search(''); scrollTo(0, 0); } }} onInput={(e) => search(e.currentTarget.value)} /></label>
        {open && <button type="button" class="text-button" onClick={() => { search(null); field.current?.blur(); scrollTo(0, 0); }}>Abbrechen</button>}
      </form>
      {notes && <Notes onClose={() => setNotes(false)} />}
      {editing && <Favorites onClose={() => setEditing(false)} />}
    </main>
  );
}
