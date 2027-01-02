import type { ComponentType } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { isDone, isRunning, lastEvent, nextEvent, seriesOf, type Series, type SeriesInfo } from '../../lib/series';
import { eventUrl, sportUrl, type Route, type SportTab } from '../../router';
import { pullNews, refresh, useStore, visit } from '../../store';
import { Frame, Missing } from '../../ui/Frame';
import { Icon, type IconName } from '../../ui/icons';
import { Empty, Logo } from '../../ui/parts';
import { News, NewsRow } from '../News';
import { PersonRow } from '../athlete/PersonRow';
import { CupMatch, CupMatches, CupNow, CupStages } from '../cup/Cup';
import { Calendar, EventRow, Program } from './Calendar';
import { EventPage } from './Event';
import { points, Rankings } from './Rankings';
import './sport.css';

export interface SportProps { slug: string; info: SeriesInfo; series: Series }

const TABS: { id: SportTab; label: string; icon: IconName; view: ComponentType<SportProps> }[] = [
  { id: 'aktuell', label: 'Aktuell', icon: 'house', view: Now },
  { id: 'kalender', label: 'Kalender', icon: 'calendar', view: Calendar },
  { id: 'wertung', label: 'Wertung', icon: 'table', view: Rankings },
  { id: 'news', label: 'News', icon: 'news', view: News },
];

/** Turnier: Begegnungen statt Terminen, Gruppen und Turnierbaum statt Wertung */
const CUP_TABS: typeof TABS = [
  { ...TABS[0], view: CupNow },
  { ...TABS[1], label: 'Spiele', view: CupMatches },
  { ...TABS[2], label: 'Turnier', view: CupStages },
  TABS[3],
];

/** Sportart ohne Vereine, gleicher Aufbau wie ein Verein. */
export function SportPage({ route }: { route: Route & { name: 'sport' } }) {
  const { slug, sub, id } = route;
  const last = useRef<SportTab>(sub ? 'kalender' : 'aktuell');
  const tab = (last.current = route.tab ?? last.current);
  const s = useStore();
  const info = seriesOf(slug);
  const series = s.series[slug];
  const loaded = !!s.index;
  useEffect(() => { if (info) visit(slug); }, [slug, loaded]);
  if (!info) return <Missing><Empty title="Sportart nicht gefunden" /></Missing>;
  const list = info.cup ? CUP_TABS : TABS;
  const { view: View } = list.find((t) => t.id === tab)!;
  return (
    <Frame slug={slug} name={info.name} short={info.short} colors={info.colors} logo={(size) => <Logo slug={slug} size={size} />} sub={info.sport === info.name ? '' : info.sport}
      at={series?.updatedAt} also={tab === 'news' && !sub ? () => pullNews(slug) : undefined} neutral big={tab === 'aktuell' && !sub} inner={!!sub} titled={!!sub} tab={tab} tabs={list.map((t) => ({ ...t, url: sportUrl(slug, t.id) }))}>
      {series && (series.cup || !info.cup) ? (sub && id ? (series.cup ? <CupMatch key={id} id={id} slug={slug} cup={series.cup} /> : <EventPage key={id} id={id} slug={slug} series={series} />) : <View key={tab} slug={slug} info={info} series={series} />)
        : s.error ? <Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty> : null}
    </Frame>
  );
}

function Now({ slug, info, series }: SportProps) {
  const s = useStore();
  const next = nextEvent(series), last = lastEvent(series);
  const news = (s.news[slug]?.items ?? []).filter((i) => i.kind === 'article').slice(0, 3);
  const leads = series.rankings.some((r) => r.lead) ? series.rankings.filter((r) => r.lead) : series.rankings.slice(0, 1);
  // Wo ein Termin genau ein Wettbewerb ist, stehen mehrere an: an einem Tag fahren oft Männer und Frauen.
  const single = !!info.tour || series.events.some((e) => e.what);
  const running = info.tour ? series.events.filter((e) => isRunning(e)) : [];
  const coming = series.events.filter((e) => !isDone(e) && !e.minor && !running.includes(e)).slice(0, 4);
  const recent = series.events.filter((e) => e.top).slice(-4).reverse();
  return (
    <>
      {running.length > 0 && <section><h2>Läuft gerade</h2><div class="list">{running.map((e) => <EventRow key={e.id} event={e} slug={slug} />)}</div></section>}
      {single && coming.length > 0 && <section><h2><a href={sportUrl(slug, 'kalender')}>Als Nächstes<Icon name="chevron" size={16} /></a></h2><div class="list">{coming.map((e) => <EventRow key={e.id} event={e} slug={slug} />)}</div></section>}
      {single && recent.length > 0 && <section><h2>Letzte Ergebnisse</h2><div class="list">{recent.map((e) => <EventRow key={e.id} event={e} slug={slug} />)}</div></section>}
      {!single && next && (
        <section>
          <h2><a href={eventUrl(slug, next.id)}>{next.name}<Icon name="chevron" size={16} /></a></h2>
          <Program event={next} />
        </section>
      )}
      {!single && last && <section><h2>{`Letztes ${info.event}`}</h2><div class="list"><EventRow event={last} slug={slug} /></div></section>}
      {leads.map((main) => (
        <section key={main.name}>
          <h2><a href={sportUrl(slug, 'wertung')}>{main.lead ? main.name : `Wertung ${main.season}`}<Icon name="chevron" size={16} /></a></h2>
          <ol class="list">{main.rows.slice(0, 3).map((r) => (
            <PersonRow key={r.name} series={slug} name={r.name} sub={r.sub} title={main.name}><span class="pos">{r.rank}</span><span class="what"><span class="name">{r.name}</span>{r.sub && <small>{r.sub}</small>}</span><b class="value">{r.value ?? points(r.points, main)}</b></PersonRow>
          ))}</ol>
        </section>
      ))}
      {news.length > 0 && <section><h2><a href={sportUrl(slug, 'news')}>News<Icon name="chevron" size={16} /></a></h2><div class="list">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div></section>}
    </>
  );
}
