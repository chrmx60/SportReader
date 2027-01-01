import { catalog } from '../lib/catalog';
import { leagueUrl } from '../router';
import { useStore } from '../store';
import { Empty } from '../ui/parts';
import { PageHead } from '../ui/PageHead';
import { Row, SeriesRow } from './search/rows';

/** Eine Sportart mit allen Wettbewerben, die es in der App gibt. */
export function Discipline({ id }: { id: string }) {
  const s = useStore();
  const sport = catalog(s.index, s.followed).find((x) => x.id === id);
  return (
    <main class="page">
      <PageHead title={sport?.name ?? ''} />
      {!sport && s.index && <Empty title="Sportart nicht gefunden" />}
      {sport && <ul class="list">
        {sport.leagues.map((l) => <li key={l.key}><Row href={leagueUrl(l.key)} name={l.name} /></li>)}
        {sport.series.map((i) => <SeriesRow key={i.key} info={i} />)}
      </ul>}
      {sport && sport.more.length > 0 && <section><h2>Nur Vereine und Kader</h2><div class="list">{sport.more.map(([item, name]) => <Row key={item} href={`#/fakten/${item}`} name={name} />)}</div></section>}
    </main>
  );
}
