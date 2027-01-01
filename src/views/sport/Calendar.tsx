import { useState } from 'preact/hooks';
import { day, month, span, surname, time, weekday } from '../../lib/format';
import { isDone, isOn, isTimed, moment, type SeriesEvent } from '../../lib/series';
import { calendarUrl } from '../../lib/subscribe';
import { eventUrl } from '../../router';
import { Empty, Info, Live, Menu, Segments } from '../../ui/parts';
import type { SportProps } from './Sport';

/** Das Datum steht schon darüber, hier reicht der Wochentag. */
const shortDay = (iso: string) => { const d = day(iso); return /^(Heute|Morgen|Gestern)$/.test(d) ? d : `${weekday(iso)}.`; };

/** Programm eines Termins: Trainings, Qualifying, Rennen. */
export function Program({ event: e, bare }: { event: SeriesEvent; /** Ort und Tage stehen schon darüber */ bare?: boolean }) {
  const where = !bare && <p class="event-place">{[e.what, e.place, span(e.start, e.end)].filter(Boolean).join(', ')}</p>;
  if (!e.sessions?.length) return <>{where}</>;
  return (
    <>
      {where}
      <div class="list">{e.sessions.map((s) => (
        s.allDay
          ? <div key={s.name} class="row session"><span class="what"><span class="name">{s.name}</span>{s.sub && <small>{s.sub}</small>}</span><span class={s.winner ? 'won' : 'when'}>{s.winner ? surname(s.winner).replaceAll('\u00a0', ' ') : day(s.start)}</span></div>
          : <div key={s.name} class={`row session${s.main ? ' main' : ''}`}><span class="name">{s.name}</span><span class="when">{isOn(s) ? <Live /> : `${shortDay(s.start)} ${time(s.start)}`}</span></div>
      ))}</div>
    </>
  );
}

/** Termin als Zeile. Entschiedenes nennt den Sieger, Kommendes die Uhrzeit. */
export function EventRow({ event: e, slug }: { event: SeriesEvent; slug: string }) {
  const when = isTimed(e) && !e.minor ? day(moment(e)) : span(e.start, e.end);
  return (
    <a class="row match" href={eventUrl(slug, e.id)}>
      <span class="what"><span class="name">{e.name}</span><small>{[when, e.what ?? e.place].filter(Boolean).join(', ')}</small></span>
      <span class="state">
        {e.cancelled ? <small>abgesagt</small> : e.top ? <b class="winner">{surname(e.top[0])}</b>
          : e.sessions?.some((s) => isOn(s)) ? <Live /> : !isDone(e) && isTimed(e) && !e.minor ? <span>{time(moment(e))}</span> : null}
      </span>
    </a>
  );
}

const chosen = new Map<string, 'next' | 'done'>();
const picked = new Map<string, string>();
export function Calendar({ slug, info, series }: SportProps) {
  const [group, setGroup] = useState(picked.get(slug) ?? 'Alle');
  const kind = (e: SeriesEvent) => (info.tour ? e.level : e.group);
  const kinds = info.tour ?? (series.events.some((e) => e.group) ? ['Frauen', 'Männer'] : []);
  const events = series.events.filter((e) => group === 'Alle' || kind(e) === group || (!info.tour && (!e.group || e.group === 'Mixed')));
  const next = events.filter((e) => !isDone(e));
  const done = events.filter((e) => isDone(e) && !e.minor).reverse();
  const [which, setWhich] = useState(chosen.get(slug) ?? (next.length ? 'next' : 'done'));
  if (!series.events.length) return <Empty title="Noch kein Kalender" />;
  const groups = new Map<string, SeriesEvent[]>();
  for (const e of which === 'next' ? next : done) groups.set(month(moment(e)), [...(groups.get(month(moment(e))) ?? []), e]);
  return (
    <>
      <Segments label="Kalender" value={which} onChange={(w) => { chosen.set(slug, w); setWhich(w); }} options={[{ value: 'next', label: 'Kommend' }, { value: 'done', label: 'Ergebnisse' }]} />
      {kinds.length > 0 && <div class="toolbar"><Menu label={info.tour ? 'Kategorie' : 'Wettbewerbe'} value={group} onChange={(g) => { picked.set(slug, g); setGroup(g); }} options={['Alle', ...kinds].map((g) => ({ value: g, label: g === 'Alle' && info.tour ? 'Alle Turniere' : g }))} /></div>}
      {!groups.size && <Empty title={which === 'next' ? 'Saison beendet' : 'Noch keine Ergebnisse'} />}
      {[...groups].map(([name, list], i) => (
        <section key={name}>
          <div class="month"><h3>{name}</h3>{which === 'next' && i === 0 && <span class="tree-tools"><a class="text-button" href={calendarUrl(slug)}>{info.subscribe ? 'Abonnieren' : 'Kalender abonnieren'}</a>{info.subscribe && <Info title="Kalender-Abo"><p>{info.subscribe}</p></Info>}</span>}</div>
          <div class="list">{list.map((e) => <EventRow key={e.id} event={e} slug={slug} />)}</div>
        </section>
      ))}
    </>
  );
}
