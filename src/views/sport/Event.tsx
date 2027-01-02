import { useEffect, useState } from 'preact/hooks';
import { span } from '../../lib/format';
import { yearBefore, type EventFile, type Series } from '../../lib/series';
import { Empty, Menu } from '../../ui/parts';
import { PersonRow } from '../athlete/PersonRow';
import { EventRow, Program } from './Calendar';
import { DrawView } from './Draw';

const BASE: string = import.meta.env.VITE_DATA_URL || './data';
/** Schon Geladenes steht beim Zurückkommen sofort da. */
const seen = new Map<string, EventFile>();

/** undefined: lädt noch, null: gibt es nicht */
function useEvent(slug: string, id: string, version: string): EventFile | null | undefined {
  const path = `sport/${slug}/${encodeURIComponent(id)}`;
  const [file, setFile] = useState<EventFile | null | undefined>(seen.get(path));
  useEffect(() => {
    let on = true;
    fetch(`${BASE}/${path}.json?t=${encodeURIComponent(version)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((f: EventFile | null) => {
      if (f) seen.set(path, f);
      if (on) setFile(f ?? seen.get(path) ?? null);
    });
    return () => { on = false; };
  }, [path, version]);
  return file;
}

/** Ein Rennen oder Turnier: vorher das Programm, danach die Ergebnisse. */
export function EventPage({ slug, id, series }: { slug: string; id: string; series: Series }) {
  const e = series.events.find((x) => x.id === id);
  const file = useEvent(slug, id, series.updatedAt);
  const [which, setWhich] = useState<string | null>(null);
  if (!e) return <Empty title="Termin nicht gefunden" />;
  const part = file?.parts.find((p) => p.name === which) ?? file?.parts[0];
  const before = yearBefore(series, e);
  // Ohne Ergebnisliste steht wenigstens der Sieger da.
  const winner = file !== undefined && !part && !file?.draw && !file?.finals && e.top?.[0];
  return (
    <>
      <h1 class="sub-title event-title">{e.name}</h1>
      {(e.top || (part && !e.cancelled)) && <p class="event-place">{[e.what, e.place, span(e.start, e.end) + (e.level ? ` ${e.end.slice(0, 4)}` : '')].filter(Boolean).join(', ')}</p>}
      {!part && file !== undefined && !e.cancelled && (!e.top || !!e.sessions?.length) && <Program event={e} bare={!!e.top} />}
      {e.note && <p class="event-place event-note">{e.note}</p>}
      {e.cancelled && (part ? <p class="event-place">Rennen abgesagt</p> : <Empty title="Abgesagt" />)}
      {part && (
        <section>
          {file!.parts.length > 1 && <div class="toolbar"><Menu label="Ergebnis" value={part.name} onChange={setWhich} options={file!.parts.map((p) => ({ value: p.name, label: p.name }))} /></div>}
          <ol class="list">{part.rows.map((r, i) => (
            <PersonRow key={i} series={slug} name={r.name} sub={r.sub} title={`${part.name} ${e.what ?? ''}`}><span class="pos">{r.pos ?? '–'}</span><span class="what"><span class="name">{r.name}</span>{r.sub && <small>{r.sub}</small>}</span>{r.value && <span class="value">{r.value}</span>}</PersonRow>
          ))}</ol>
        </section>
      )}
      {winner && <section><h2>Sieger</h2><ul class="list"><PersonRow series={slug} name={winner} title={e.what}><span class="name">{winner}</span></PersonRow></ul></section>}
      {file?.draw && <DrawView key={id} draw={file.draw} />}
      {file?.finals?.map((f) => (
        <section key={f.name}><h2>{f.name}</h2><div class="list"><div class="row final"><span class="what"><span class="name">{f.a.join(' und ')}</span><small>{[f.score, f.b.length && `gegen ${f.b.join(' und ')}`].filter(Boolean).join(' ')}</small></span></div></div></section>
      ))}
      {part && !e.cancelled && !!e.sessions?.length && (!e.top || e.sessions[0].allDay) && <section><h2>{e.sessions?.[0].allDay ? 'Etappen' : 'Programm'}</h2><Program event={e} bare /></section>}
      {!e.top && before && <section><h2>Im Vorjahr</h2><div class="list"><EventRow event={before} slug={slug} /></div></section>}
    </>
  );
}
