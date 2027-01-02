import { useState } from 'preact/hooks';
import type { SeasonTable } from '../../lib/bio';
import { Segments } from '../../ui/parts';

const LONG: Record<string, string> = { Sp: 'Spiele', GP: 'Spiele', T: 'Tore', V: 'Vorlagen', A: 'Vorlagen', Pkt: 'Punkte', '+/−': 'Plus/Minus', '+/-': 'Plus/Minus', SM: 'Strafminuten', GTS: 'Gegentore pro Spiel', SO: 'Spiele ohne Gegentor' };
/** Auf dem iPhone ist Platz für vier Werte. Torhüter haben andere Spalten als Feldspieler. */
const pick = (labels: string[]) => {
  const want = labels.includes('Pkt') ? ['Sp', 'T', 'V', 'Pkt'] : ['Sp', 'GTS', 'GAA', 'Sv%', 'SV%', 'SO'];
  const hit = want.flatMap((w) => { const i = labels.indexOf(w); return i < 0 ? [] : [i]; });
  return (hit.length > 1 ? hit : labels.map((_, i) => i)).slice(0, 4);
};

/** Karriere Saison für Saison. */
export function Seasons({ table, title = 'Saison für Saison' }: { table: SeasonTable; title?: string }) {
  const [part, setPart] = useState<'main' | 'playoffs'>('main');
  const [all, setAll] = useState(false);
  const cols = pick(table.labels);
  const played = (r: SeasonTable['rows'][number]) => /^\d/.test(r[part][0] ?? '');
  const rows = table.rows.filter(played);
  const playoffs = table.rows.some((r) => /^\d/.test(r.playoffs[0] ?? ''));
  return (
    <section class="seasons">
      <h2>{title}</h2>
      {playoffs && <Segments label="Abschnitt" value={part} onChange={setPart} options={[{ value: 'main', label: 'Hauptrunde' }, { value: 'playoffs', label: 'Playoffs' }]} />}
      <table>
        <thead><tr><th scope="col"><span class="sr">Saison und Verein</span></th>{cols.map((c) => <th key={c} scope="col"><abbr title={LONG[table.labels[c]] ?? table.labels[c]}>{table.labels[c]}</abbr></th>)}</tr></thead>
        <tbody>
          {rows.slice(0, all ? undefined : 6).map((r, i) => (
            <tr key={i}><th scope="row"><span class="name">{r.team}</span><small>{r.season}{r.league && `, ${r.league}`}</small></th>{cols.map((c) => <td key={c}>{r[part][c] || '–'}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {rows.length > 6 && !all && <button type="button" class="text-button" onClick={() => setAll(true)}>Alle {rows.length}</button>}
    </section>
  );
}
