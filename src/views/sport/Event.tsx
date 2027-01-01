import { useEffect, useState } from 'preact/hooks';
import { span } from '../../lib/format';
import type { EventFile, Series } from '../../lib/series';
import { Empty, Menu } from '../../ui/parts';
import { Program } from './Calendar';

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
  return (
    <>
      <h1 class="sub-title event-title">{e.name}</h1>
      {(e.top || (part && !e.cancelled)) && <p class="event-place">{[e.what, e.place, span(e.start, e.end)].filter(Boolean).join(', ')}</p>}
      {e.cancelled && part && <p class="event-place">Rennen abgesagt</p>}
      {e.cancelled && !part ? <Empty title="Abgesagt" /> : part ? (
        <section>
          {file!.parts.length > 1 && <div class="toolbar"><Menu label="Ergebnis" value={part.name} onChange={setWhich} options={file!.parts.map((p) => ({ value: p.name, label: p.name }))} /></div>}
          <ol class="list">{part.rows.map((r, i) => (
            <li key={i} class="row"><span class="pos">{r.pos ?? '–'}</span><span class="what"><span class="name">{r.name}</span>{r.sub && <small>{r.sub}</small>}</span>{r.value && <span class="value">{r.value}</span>}</li>
          ))}</ol>
        </section>
      ) : file === null && <Program event={e} />}
      {part && !e.cancelled && (!e.top || e.sessions?.[0].allDay) && <section><h2>{e.sessions?.[0].allDay ? 'Etappen' : 'Programm'}</h2><Program event={e} bare /></section>}
    </>
  );
}
