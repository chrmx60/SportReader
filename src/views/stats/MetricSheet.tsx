import type { League } from '../../lib/types';
import { ranking, show, type Entity, type Metric } from '../../lib/metrics';
import { teamUrl } from '../../router';
import { seasonName, teamIn } from './data';
import { Info, Logo, Sheet } from '../../ui/parts';

const LIMIT = 50;

export interface Picked { entity: Entity; color: string; year?: number | null }
interface Line { entity: Entity; value: number; rank: number | null }

/** Die Auswahl steht immer in der Liste: hinter Platz 50 angehängt, aus anderen Saisons ohne Platz nach ihrem Wert einsortiert. */
function withPicked(list: Entity[], m: Metric, picked: Picked[]): Line[] {
  const all = ranking(list, m);
  const rows: Line[] = all.filter((r, i) => i < LIMIT || picked.some((p) => p.entity.id === r.entity.id));
  for (const { entity } of picked) {
    const value = m.value(entity.values);
    if (value == null || !Number.isFinite(value) || rows.some((r) => r.entity.id === entity.id)) continue;
    const at = rows.findIndex((r) => (m.low ? r.value > value : r.value < value));
    rows.splice(at < 0 ? rows.length : at, 0, { entity, value, rank: null });
  }
  return rows;
}

/** Rangliste der ganzen Liga zu einem Wert. */
export function MetricSheet({ metric, list, league, own, picked = [], onPick, onClose }: { metric: Metric; list: Entity[]; league: League; own?: string; /** Auswahl aus dem Vergleich */ picked?: Picked[]; onPick?: (e: Entity) => void; onClose: () => void }) {
  const rows = withPicked(list, metric, picked);
  return (
    <Sheet title={metric.label} onClose={onClose}>
      <div>
        {metric.info && <div class="sheet-info"><Info title={metric.label}><p>{metric.info}</p></Info></div>}
        <RankList rows={rows} metric={metric} league={league} own={own} picked={picked} onPick={onPick} />
      </div>
    </Sheet>
  );
}

export function RankList({ rows, metric, league, own, picked = [], plain, onPick }: { rows: Line[]; metric: Metric; league: League; own?: string; picked?: Picked[]; /** ohne Logos, wenn alle vom selben Verein sind */ plain?: boolean; onPick?: (e: Entity) => void }) {
  /** Im eigenen Verein zählt der Platz unter den Mitspielern, nicht der in der Liga. */
  const inTeam = (i: number) => rows.findIndex((r) => r.value === rows[i].value) + 1;
  return (
    <ol class="list ranks">
      {rows.map(({ entity: e, value, rank }, i) => {
        const mine = picked.find((p) => p.entity.id === e.id);
        const body = (
          <>
            <span class="rank">{plain ? inTeam(i) : rank}</span>
            {!plain && <Logo team={teamIn(league, e.team)} size={28} />}
            <span class="name">{e.name}{mine?.year && <small> {seasonName(mine.year)}</small>}</span>
            <span class="value">{show(metric, value)}</span>
          </>
        );
        const cls = `row${mine ? ' chosen' : e.team === own ? ' own' : ''}`;
        return (
          <li key={e.id} style={mine && { '--mine': mine.color }} aria-current={mine ? 'true' : undefined}>
            {onPick ? <button type="button" class={cls} onClick={() => onPick(e)}>{body}</button>
              : e.id.split('@')[0] === e.team ? <a class={cls} href={teamUrl(e.team, 'statistik')}>{body}</a>
              : <div class={cls}>{body}</div>}
          </li>
        );
      })}
    </ol>
  );
}
