import type { ComponentChildren } from 'preact';
import { useDeferredValue } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';
import { catalog } from '../lib/catalog';
import { clubStyle } from '../lib/club';
import { day, span, surname, time } from '../lib/format';
import type { Cup, Match } from '../lib/types';
import { isDivided, place, placeIn } from '../lib/divisions';
import { fixtures, outcome, standings } from '../lib/table';
import { coming, currentStage, ownTeam, results, stagesOf } from '../lib/cup';
import { isOn, isTimed, lastEvent, moment, nextEvent, seriesOf } from '../lib/series';
import { leagueInfo } from '../lib/leagues';
import { glance, roundNow } from '../lib/rounds';
import { SPORT_NAMES } from '../lib/sports';
import { leagueUrl, sportUrl, teamUrl } from '../router';
import { competing, competitionsOf, leagueOf, shareUrl, teamOf, toggle, useStore } from '../store';
import { Icon } from '../ui/icons';
import { NO_LEAGUE } from '../lib/club';
import { Info, isLive, Live, Logo } from '../ui/parts';
import { recent, Recents, Results } from './search/Results';

// Beim Zurückkehren aus einem Treffer steht die Suche noch da.
let last: string | null = null;

function Card({ slug, editing }: { slug: string; editing: boolean }) {
  const s = useStore();
  const team = teamOf(s, slug);
  const league = leagueOf(s, slug);
  if (!team) return s.index ? null : <li class="club-card blank" aria-hidden="true" />;
  const list = fixtures(competitionsOf(s, slug), slug);
  const next = list.find((f) => isLive(f.match)) ?? list.find((f) => f.match.status === 'scheduled');
  const shown = [list.findLast((f) => f.match.status === 'final'), next].filter((f) => !!f);
  const rank = league && place(league, slug);
  const body = (
    <>
      <span class="club-id">
        <Logo team={team} size={60} />
        <span><strong class="club-name">{team.name}</strong><span class="club-sub">{rank?.played ? `Platz ${rank.rank}${league && isDivided(league) ? `, ${placeIn(league, slug)}` : ''}` : league?.name ?? (competing(s, slug) ? '' : NO_LEAGUE)}</span></span>
      </span>
      <span class="club-games">
        {shown.map(({ match: m, league: from }) => {
          const other = from.teams.find((t) => t.slug === (m.home === slug ? m.away : m.home));
          return (
            <span class="club-next" key={m.id}>
              {isLive(m) ? <Live /> : <span>{m.status === 'final' || m.tentative ? day(m.utc) : `${day(m.utc)}, ${time(m.utc)}`}</span>}
              <span class="club-other">{m.hs != null && <b>{m.status === 'final' ? `${outcome(m, slug)} ` : ''}{m.hs}:{m.as}</b>}{other?.short}<Logo team={other} size={28} /></span>
            </span>
          );
        })}
      </span>
    </>
  );
  return <Slot slug={slug} name={team.name} colors={team.colors} url={teamUrl(slug)} editing={editing}>{body}</Slot>;
}

function Slot({ slug, name, colors, url, editing, children }: { slug: string; name: string; colors: string[]; url: string; editing: boolean; children: ComponentChildren }) {
  const style = clubStyle({ colors });
  return (
    <li class="club-slot">
      {editing ? (
        <div class="club-card" style={style}>{children}
          <button type="button" class="remove" aria-label={`${name} entfernen`} onClick={() => toggle(slug)}><Icon name="minus" size={18} /></button>
        </div>
      ) : <a class="club-card" data-club={slug} style={style} href={url}>{children}</a>}
    </li>
  );
}

/** Liga: wer oben steht, dazu das laufende oder nächste Spiel. */
function LeagueCard({ slug, editing }: { slug: string; editing: boolean }) {
  const s = useStore();
  const info = leagueInfo(slug)!;
  const entry = s.index?.leagues.find((l) => l.key === slug);
  const league = s.leagues[slug];
  const team = (x?: string) => league?.teams.find((t) => t.slug === x);
  const { live, next, last } = glance(league?.matches ?? [], s.followed, 1);
  const first = league && !league.stages && !isDivided(league) && standings(league)[0];
  const m = live[0] ?? next[0] ?? last[0];
  return (
    <Slot slug={slug} name={entry?.name ?? info.short} colors={info.colors} url={leagueUrl(slug)} editing={editing}>
      <span class="club-id"><Logo slug={slug} size={60} /><span><strong class="club-name">{entry?.name ?? info.short}</strong><span class="club-sub">{league ? roundNow(league) || SPORT_NAMES[league.sport] : ''}</span></span></span>
      <span class="club-games">
        {first && first.played > 0 && <span class="club-next"><span>Platz 1</span><span class="club-other">{team(first.slug)?.short}<Logo team={team(first.slug)} size={28} /></span></span>}
        {m && <span class="club-next cup-line">{isLive(m) ? <Live /> : <span>{m.status === 'final' || m.tentative ? day(m.utc) : `${day(m.utc)}, ${time(m.utc)}`}</span>}
          <span class="club-other"><Logo team={team(m.home)} size={28} /><b>{m.hs != null ? `${m.hs}:${m.as}` : '–'}</b><Logo team={team(m.away)} size={28} /></span></span>}
      </span>
    </Slot>
  );
}

/** Turnier: letztes Ergebnis und nächstes Spiel, solange das eigene Team dabei ist von diesem. */
function CupLines({ cup }: { cup: Cup }) {
  const own = ownTeam(cup, useStore().followed);
  const fits = (m: Match) => !own || m.home === own || m.away === own;
  const team = (s: string) => cup.teams.find((t) => t.slug === s);
  const next = coming(cup).find(fits);
  const shown = [results(cup).findLast(fits), next].filter((x): x is Match => !!x);
  if (!shown.length && cup.start) return <span class="club-next"><span>{span(`${cup.start}T12:00:00Z`, `${cup.end}T12:00:00Z`)}</span></span>;
  return <>{shown.map((m) => {
    const [a, b] = [team(m.home), team(m.away)];
    // Vereine erkennt man am Logo, Länder und Spieler brauchen ihr Kürzel.
    const side = (t: typeof a) => (t?.open ? 'Offen' : t?.code);
    return (
      <span class="club-next cup-line" key={m.id}>
        {isLive(m) ? <Live /> : <span>{m.status === 'final' || m.tentative ? day(m.utc) : `${day(m.utc)}, ${time(m.utc)}`}</span>}
        <span class="club-other">{side(a)}{(cup.sport !== 'darts') && <Logo team={a} size={26} />}<b>{m.hs != null ? `${m.hs}:${m.as}` : '–'}</b>{(cup.sport !== 'darts') && <Logo team={b} size={26} />}{side(b)}</span>
      </span>
    );
  })}</>;
}
const stageName = (cup: Cup) => { const s = stagesOf(cup)[currentStage(cup)]; return s?.knockout ? coming(cup)[0]?.roundName?.replace(/\s*(Hin|Rück)spiele$/, '') ?? 'Beendet' : s?.name; };

/** Sportart ohne Vereine: letzter Sieger und nächster Termin. */
function SeriesCard({ slug, editing }: { slug: string; editing: boolean }) {
  const info = seriesOf(slug)!;
  const data = useStore().series[slug];
  // Von einer Tour zeigt die Karte nur die großen Turniere, sonst stünde dort jede Woche ein anderes.
  const shown = data && info.tour ? { ...data, events: data.events.filter((e) => e.big) } : data;
  const last = shown && lastEvent(shown), next = shown && nextEvent(shown);
  const on = next?.sessions?.some((s) => isOn(s));
  return (
    <Slot slug={slug} name={info.name} colors={info.colors} url={sportUrl(slug)} editing={editing}>
      <span class="club-id"><Logo slug={slug} size={60} /><span><strong class="club-name">{info.name}</strong><span class="club-sub">{data?.cup?.matches.length ? stageName(data.cup) : info.sport === info.name ? '' : info.sport}</span></span></span>
      <span class="club-games">
        {data?.cup && <CupLines cup={data.cup} />}
        {last && <span class="club-next"><span>{last.name}</span><span class="club-other"><b>{last.what ? surname(last.top![0]) : last.top![0]}</b></span></span>}
        {next && <span class="club-next">{on ? <Live /> : <span>{isTimed(next) && !next.minor ? `${day(moment(next))}, ${time(moment(next))}` : span(next.start, next.end)}</span>}<span class="club-other">{next.name}</span></span>}
      </span>
    </Slot>
  );
}

export function Home() {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'SportReader', url: shareUrl() });
      else { await navigator.clipboard.writeText(shareUrl()); setCopied(true); }
    } catch { /* abgebrochen */ }
  };
  const on = editing && s.followed.length > 0;
  /** null: Suche zu */
  const [query, setQuery] = useState(last);
  const field = useRef<HTMLInputElement>(null);
  const search = (q: string | null) => { last = q; setQuery(q); };
  const q = useDeferredValue(query?.trim() ?? '');
  const seen = query != null && !q ? recent() : [];
  return (
    <main class="page home">
      <header class="home-head">
        <h1>{query == null ? 'Favoriten' : 'Suche'}</h1>
        {query == null && s.followed.length > 0 && <button type="button" class="text-button" onClick={() => setEditing(!editing)}>{on ? 'Fertig' : 'Bearbeiten'}</button>}
      </header>
      <form class="finder" role="search" onSubmit={(e) => { e.preventDefault(); field.current?.blur(); }}>
        <label><Icon name="search" size={18} />
          <input ref={field} type="search" enterkeyhint="search" placeholder="Verein, Liga oder Spieler" aria-label="Verein, Liga, Sportart oder Spieler suchen" autocomplete="off" autocorrect="off" spellcheck={false}
            value={query ?? ''} onFocus={() => query == null && search('')} onInput={(e) => search(e.currentTarget.value)} /></label>
        {query != null && <button type="button" class="text-button" onClick={() => { search(null); field.current?.blur(); }}>Abbrechen</button>}
      </form>
      {q ? <Results q={q} /> : seen.length > 0 ? <Recents list={seen} /> : <>
      <nav class="sports" aria-label="Sportarten"><ul>{catalog(s.index, s.followed).map((x) => <li key={x.id}><a href={x.url}>{x.name}</a></li>)}</ul></nav>
      <ul class={`clubs${on ? ' editing' : ''}${s.followed.length > 4 ? ' compact' : ''}`}>{s.followed.map((x) => (seriesOf(x) ? <SeriesCard key={x} slug={x} editing={on} /> : leagueInfo(x) ? <LeagueCard key={x} slug={x} editing={on} /> : <Card key={x} slug={x} editing={on} />))}</ul>
      {(on || !s.followed.length) && <button type="button" class="add-club" onClick={() => { setEditing(false); field.current?.focus(); }}><Icon name="plus" size={18} />Hinzufügen</button>}
      <footer class="home-foot">
        {on && <button type="button" class="text-button" onClick={share}>{copied ? 'Link kopiert' : 'Auswahl teilen'}</button>}
        <Info title="Quellen">
          <p>Spieldaten von <a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB</a>, lizenziert unter ODbL 1.0, und <a href="https://www.thesportsdb.com" target="_blank" rel="noopener">TheSportsDB</a>.</p>
          <p>Formel 1 von <a href="https://openf1.org" target="_blank" rel="noopener">OpenF1</a>, lizenziert unter CC BY-NC-SA 4.0.</p>
          <p>MotoGP, Wintersport, Tennis und Golf aus <a href="https://de.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0).</p>
          <p>DEL-Statistiken von <a href="https://www.penny-del.org/statistik" target="_blank" rel="noopener">PENNY DEL</a>.</p>
          <p>Kader, Profile und Fakten aus <a href="https://de.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0) und <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0), Fotos von <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>.</p>
          <p>Flaggen von <a href="https://github.com/HatScripts/circle-flags" target="_blank" rel="noopener">circle-flags</a> (MIT).</p>
          <p>Logos gehören den jeweiligen Vereinen und Veranstaltern.</p>
        </Info>
      </footer>
      </>}
    </main>
  );
}
