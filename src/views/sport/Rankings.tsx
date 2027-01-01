import { useState } from 'preact/hooks';
import { Empty, Menu, Segments } from '../../ui/parts';
import { fullDate, num } from '../../lib/format';
import type { Ranking } from '../../lib/series';
import type { SportProps } from './Sport';

export const points = (n: number, { digits }: Ranking) => (digits ? num(n, digits) : n.toLocaleString('de-DE'));

const chosen = new Map<string, string>();
export function Rankings({ slug, series: { rankings } }: SportProps) {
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
          <li key={i} class="row"><span class="pos">{r.rank}</span><span class="what"><span class="name">{r.name}</span>{r.sub && <small>{r.sub}</small>}</span><b class="value">{r.value ?? points(r.points, table)}</b></li>
        ))}</ol>
      </section>
    </>
  );
}
