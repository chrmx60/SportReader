import { useEffect, useState } from 'preact/hooks';
import { aheadOf, balanceOf, extraOf, matchesOf, outcomeOf, standingsOf, telling } from '../../lib/athlete';
import { athleteField, FIELDS, type AthleteResult } from '../../lib/athletes';
import { day, span } from '../../lib/format';
import { person, useLoad } from '../../lib/lookup';
import type { Series } from '../../lib/series';
import { back, eventUrl, sportUrl } from '../../router';
import { pullNews, refresh, useStore, visit } from '../../store';
import { Icon } from '../../ui/icons';
import { Empty, Result, Segments } from '../../ui/parts';
import { Facts, Loading } from '../lookup/parts';
import { percent } from '../Forecast';
import { NewsRow } from '../News';
import { About, Photo } from '../Player';
import { Toggle } from '../search/rows';
import { EventRow } from '../sport/Calendar';
import { points } from '../sport/Rankings';
import { personUrl } from './PersonRow';
import { faceOf } from './Face';
import '../search/search.css';
import '../sport/sport.css';
import './athlete.css';

const FEW = 6;

/** Ein Einzelsportler: wo er steht, was kommt, was war. */
export function AthletePage({ slug }: { slug: string }) {
  const s = useStore();
  const a = s.athletes[slug];
  const info = FIELDS[athleteField(slug)];
  const loaded = !!s.index;
  const [part, setPart] = useState<'season' | 'profile'>('season');
  const [photo, setPhoto] = useState(false);
  useEffect(() => { if (info) { visit(slug); pullNews(slug); } }, [slug, loaded]);
  useEffect(() => { if (a) faceOf(slug, a); }, [a]);
  const list = (info?.series ?? []).map((k) => s.series[k]).filter((x): x is Series => !!x);
  return (
    <main class="page athlete">
      <header class="page-head athlete-head">
        <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
        {a && <Toggle slug={slug} name={a.name} />}
      </header>
      {!info || a === null ? <Empty title="Sportler nicht gefunden" />
        : !a ? (s.error ? <Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty> : <Loading />)
        : <>
          <div class="person">
            <Photo profile={a} name={a.name} onPhoto={setPhoto} />
            <div><h1>{a.name}</h1><p>{[info.sport, a.sub].filter(Boolean).join(', ')}</p></div>
          </div>
          {a.item && <Segments label="Ansicht" value={part} onChange={setPart} options={[{ value: 'season', label: 'Aktuell' }, { value: 'profile', label: 'Steckbrief' }]} />}
          {part === 'season' ? <Season slug={slug} list={list} /> : <Profile item={a.item!} photo={photo} />}
        </>}
    </main>
  );
}

function Profile({ item, photo }: { item: string; photo: boolean }) {
  const found = useLoad(`p:${item}`, () => person(item));
  if (found.data === undefined) return <Loading />;
  if (!found.data) return <Empty title={found.failed ? 'Keine Verbindung' : 'Noch kein Steckbrief'} />;
  return <div class="about"><About solo d={{ id: item, ids: new Set<string>(), entry: undefined, squad: undefined, profile: found.data, article: found.data.article }} photo={photo} /></div>;
}

function Season({ slug, list }: { slug: string; list: Series[] }) {
  const s = useStore();
  const a = s.athletes[slug]!;
  const [all, setAll] = useState(false);
  const ahead = aheadOf(slug, a, list);
  const standings = standingsOf(slug, list);
  const balance = balanceOf(slug, a);
  const results = telling(a).filter((r) => !r.on);
  const games = matchesOf(a).slice(0, 5);
  // Was die News der Sportart schon kennen, steht sofort da, die eigene Suche ergänzt es.
  const named = new RegExp(`(^|[^\\p{L}])${a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L}{2})`, 'iu');
  const own = s.news[slug]?.items ?? [];
  const news = [...own, ...list.flatMap((x) => s.news[x.key]?.items ?? []).filter((i) => named.test(i.title) && !own.some((o) => o.url === i.url))]
    .filter((i) => i.kind === 'article').sort((x, y) => y.date.localeCompare(x.date));
  const label = (season: number) => { const now = list[0]?.rankings.find((r) => !r.date)?.season; return String(now ?? '').startsWith(`${season}/`) ? now : season; };
  let year = 0;
  return (
    <>
      {ahead && <section><h2>{ahead.title}</h2><div class="list">{ahead.events.map(({ series, event }) => <EventRow key={event.id} event={event} slug={series} />)}</div></section>}
      {standings.length > 0 && (
        <section>
          <h2>Wertungen</h2>
          <div class="list">{standings.map(({ series, table, row, chance }) => (
            <a key={table.name} class="row" href={sportUrl(series, 'wertung')}>
              <span class="what"><span class="name">{table.name}</span><small>{[`${row.value ?? points(row.points, table)}${/Siege|Preisgeld/.test(table.name) ? '' : ' Punkte'}`, chance != null && `Siegchance ${percent(chance)}`].filter(Boolean).join(', ')}</small></span>
              <span class="state"><b>{row.rank}.</b></span>
            </a>
          ))}</div>
        </section>
      )}
      {games.length > 0 && (
        <section>
          <h2>Letzte Spiele</h2>
          <div class="list">{games.map(({ r, m }) => {
            const body = <>
              <span class="what"><span class="name">{m.o}</span><small class="name">{m.r}, {r.e.name}</small></span>
              <span class="state"><span>{m.s.map(([x, y]) => `${x}:${y}`).join(' ')}</span>{m.n && <small>{m.n}</small>}</span>
              {m.w != null && <Result o={m.w ? 'S' : 'N'} />}
            </>;
            const url = personUrl(r.e.series, m.o);
            return url ? <a key={r.e.id + m.r} class="row match" href={url}>{body}</a> : <div key={r.e.id + m.r} class="row match">{body}</div>;
          })}</div>
        </section>
      )}
      {results.length > 0 && (
        <section>
          <h2>Ergebnisse</h2>
          {(all ? results : results.slice(0, FEW)).reduce<{ year: number; rows: AthleteResult[] }[]>((g, r) => {
            const y = Number(r.e.end.slice(0, 4));
            if (y !== year) { year = y; g.push({ year: y, rows: [] }); }
            g.at(-1)!.rows.push(r);
            return g;
          }, []).map((g) => <div key={g.year} class="list"><h3 class="year">{g.year}</h3>{g.rows.map((r) => <ResultLine key={`${r.e.series}${r.e.id}${r.w}`} r={r} />)}</div>)}
          {!all && results.length > FEW && <button type="button" class="text-button" onClick={() => setAll(true)}>Alle {results.length}</button>}
        </section>
      )}
      {balance && <section><h2>Saison {label(balance.season)}</h2><Facts rows={balance.rows} /></section>}
      {news.length > 0 && <section><h2>News</h2><div class="list">{news.slice(0, 10).map((i) => <NewsRow key={i.url} item={i} />)}</div></section>}
    </>
  );
}

function ResultLine({ r }: { r: AthleteResult }) {
  const text = outcomeOf(r);
  const place = r.p != null && !r.round;
  return (
    <a class="row match" href={eventUrl(r.e.series, r.e.id)}>
      <span class="what"><span class="name">{r.e.name}</span><small>{[r.e.start.slice(0, 10) === r.e.end.slice(0, 10) ? day(r.e.end) : span(r.e.start, r.e.end), r.e.what?.replace(/ (Männer|Frauen)$/, '').replace(/^(Männer|Frauen)$/, ''), extraOf(r)].filter(Boolean).join(', ')}</small></span>
      <span class="state">{place || r.p === 1 ? <b>{text}</b> : <span class="round">{text}</span>}</span>
    </a>
  );
}
