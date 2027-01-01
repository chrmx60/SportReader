import type { League } from '../../lib/types';
import { ranking, show, type Entity, type Metric } from '../../lib/metrics';
import { teamUrl } from '../../router';
import { teamIn } from './data';
import { Info, Logo, Sheet } from '../../ui/parts';

const LIMIT = 50;

/** Rangliste der ganzen Liga zu einem Wert. */
export function MetricSheet({ metric, list, league, own, onPick, onClose }: { metric: Metric; list: Entity[]; league: League; own: string; onPick?: (e: Entity) => void; onClose: () => void }) {
  const rows = ranking(list, metric);
  return (
    <Sheet title={metric.label} onClose={onClose}>
      <div>
        {metric.info && <div class="sheet-info"><Info title={metric.label}><p>{metric.info}</p></Info></div>}
        <RankList rows={rows.slice(0, LIMIT)} metric={metric} league={league} own={own} onPick={onPick} />
      </div>
    </Sheet>
  );
}

export function RankList({ rows, metric, league, own, plain, onPick }: { rows: ReturnType<typeof ranking>; metric: Metric; league: League; own?: string; /** ohne Logos, wenn alle vom selben Verein sind */ plain?: boolean; onPick?: (e: Entity) => void }) {
  return (
    <ol class="list ranks">
      {rows.map(({ entity: e, value, rank }) => {
        const body = (
          <>
            <span class="rank">{rank}</span>
            {!plain && <Logo team={teamIn(league, e.team)} size={28} />}
            <span class="name">{e.name}</span>
            <span class="value">{show(metric, value)}</span>
          </>
        );
        const cls = `row${e.team === own ? ' own' : ''}`;
        return (
          <li key={e.id}>
            {onPick ? <button type="button" class={cls} onClick={() => onPick(e)}>{body}</button>
              : e.id === e.team ? <a class={cls} href={teamUrl(e.team, 'statistik')}>{body}</a>
              : <div class={cls}>{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}
