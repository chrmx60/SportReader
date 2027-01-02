import { useState } from 'preact/hooks';
import { Empty, Info, Menu, Segments } from '../../ui/parts';
import { fullDate, num } from '../../lib/format';
import type { Outlook, Ranking } from '../../lib/series';
import { athleteSlug } from '../../lib/athletes';
import { athleteUrl } from '../../router';
import { PersonRow } from '../athlete/PersonRow';
import { percent } from '../Forecast';
import type { SportProps } from './Sport';

export const points = (n: number, { digits }: Ranking) => (digits ? num(n, digits) : n.toLocaleString('de-DE'));

const chosen = new Map<string, string>();
const ahead = new Set<string>();
/** Stand der Wertungen, dazu die Prognose, wo es eine gibt */
export function Rankings(props: SportProps) {
  const { slug, series: { forecast } } = props;
  const [view, setView] = useState<'now' | 'end'>(ahead.has(slug) ? 'end' : 'now');
  if (!forecast?.length) return <Standings {...props} />;
  const show = (v: 'now' | 'end') => { if (v === 'end') ahead.add(slug); else ahead.delete(slug); setView(v); };
  return (
    <>
      <Segments label="Wertung" value={view} onChange={show} options={[{ value: 'now', label: 'Aktuell' }, { value: 'end', label: 'Prognose' }]} />
      {view === 'end' ? <Chances slug={slug} list={forecast} /> : <Standings {...props} />}
    </>
  );
}

function Chances({ slug, list }: { slug: string; list: Outlook[] }) {
  const [which, setWhich] = useState(chosen.get(slug));
  const f = list.find((x) => x.name === which) ?? list[0];
  return (
    <>
      {list.length > 1 && <div class="toolbar"><Menu label="Wertung" value={f.name} onChange={(v) => { chosen.set(slug, v); setWhich(v); }} options={list.map((x) => ({ value: x.name, label: x.name }))} /></div>}
      <section class="chances">
        <div class="toolbar">
          <h3>{f.left === 1 ? 'Noch 1 Rennen' : `Noch ${f.left} Rennen`}</h3>
          <Info title="Prognose">
            <p>Die restlichen Rennen werden 4.000-mal durchgespielt. Grundlage sind die Ergebnisse dieser Saison. Verletzungen und Absagen, die noch kommen, kennt die Prognose nicht.</p>
            <p>An früheren Saisons geprüft: Was hier mit 60 % steht, trat dort auch in rund 6 von 10 Fällen ein. Sehr hohe Chancen waren etwas zu hoch.</p>
          </Info>
        </div>
        <table class="standings">
          <thead><tr><th scope="col"><span class="sr">Name</span></th><th scope="col"><abbr title="Punkte am Saisonende, geschätzt">Pkt</abbr></th>{f.goals.map((g) => <th key={g} scope="col">{g}</th>)}</tr></thead>
          <tbody>{f.rows.map((r) => (
            <tr key={r.name}>
              <th scope="row"><a class="what" href={athleteUrl(athleteSlug(slug, r.name)!)}><span class="name">{r.name}</span>{r.sub && <small>{r.sub}</small>}</a></th>
              <td>{r.points.toLocaleString('de-DE')}</td>{r.chances.map((p, i) => <td key={i} class={i ? '' : 'points'}>{percent(p)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </section>
    </>
  );
}

function Standings({ slug, series: { rankings } }: SportProps) {
  const [which, setWhich] = useState(chosen.get(slug) ?? rankings[0]?.name);
  const table = rankings.find((r) => r.name === which) ?? rankings[0];
  if (!table) return <Empty title="Noch keine Wertung" />;
  const pick = (v: string) => { chosen.set(slug, v); setWhich(v); };
  const options = rankings.map((r) => ({ value: r.name, label: r.name }));
  return (
    <>
      {options.length > 3 || options.reduce((n, o) => n + o.label.length, 0) > 30 ? <div class="toolbar"><Menu label="Wertung" value={table.name} onChange={pick} options={options} /></div>
        : options.length > 1 && <Segments label="Wertung" value={table.name} onChange={pick} options={options} />}
      <section>
        <h3>{table.date ? fullDate(table.date) : `Saison ${table.season}`}</h3>
        <ol class="list">{table.rows.map((r, i) => (
          <PersonRow key={i} series={slug} name={r.name} sub={r.sub} title={table.name}><span class="pos">{r.rank}</span><span class="what"><span class="name">{r.name}</span>{r.sub && <small>{r.sub}</small>}</span><b class="value">{r.value ?? points(r.points, table)}</b></PersonRow>
        ))}</ol>
      </section>
    </>
  );
}
