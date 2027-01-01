import { useMemo, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { ranking, show, type Entity, type Metric } from '../../lib/metrics';
import { Menu } from '../../ui/parts';
import { openCompare } from '../Stats';
import { Career } from './Career';
import { goaliePool, groupsOf, scorerPool, skaterPool, usePeriod, useRich, type Period, type Pool } from './data';
import { MetricSheet } from './MetricSheet';
import { ShotMap } from './ShotMap';
import { Strip } from './Strip';

export interface Numbers { entity: Entity; pool: Pool; kind: 'skaters' | 'goalies' | 'scorers'; cells?: Record<string, [number, number]>; info?: { pos: 'G' | 'D' | 'F'; no: number | null; born: string } }

/** Zahlen eines Spielers. undefined: lädt noch, null: keine vorhanden. `match` findet ihn in der Liste. */
export function useNumbers(league: League, match: ((e: Entity) => boolean) | undefined, year?: string): Numbers | null | undefined {
  const now = useRich(league);
  const { rich, loading } = usePeriod(league, now ?? null, (year as Period) || 'all');
  return useMemo(() => {
    if (!match || now === undefined || loading) return undefined;
    const pools: [Numbers['kind'], Pool][] = rich ? [['skaters', skaterPool(rich, 'all')], ['goalies', goaliePool(rich, 'all')]] : [['scorers', scorerPool(league)]];
    for (const [kind, pool] of pools) {
      const entity = pool.list.find(match);
      if (entity) return { entity, pool, kind, cells: kind === 'skaters' ? rich?.shots.p[entity.id] : undefined, info: rich?.players.find((p) => p.id === entity.id) };
    }
    return null;
  }, [league, now, rich, loading, match]);
}

export function PlayerNumbers({ of: n, slug, league, year }: { of: Numbers; slug: string; league: League; year?: string }) {
  const { entity: e, pool, kind, cells } = n;
  const groups = groupsOf(pool.metrics);
  const [group, setGroup] = useState(groups[0]);
  const [metric, setMetric] = useState<Metric | null>(null);
  const compare = (ids: string[]) => openCompare(slug, league.key, kind, ids);
  return (
    <div class="stats">
      <div class="toolbar">
        {groups.length > 1 ? <Menu label="Bereich" value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: g }))} /> : <span />}
        <button type="button" class="text-button strong" onClick={() => compare([year ? `${e.id}@${year}` : e.id])}>Vergleichen</button>
      </div>
      <div class="list values">
        {pool.metrics.filter((m) => m.group === group).map((m) => {
          const own = ranking(pool.list, m).find((r) => r.entity.id === e.id);
          return (
            <button key={m.id} type="button" class="row stacked" onClick={() => setMetric(m)}>
              <span class="label">{m.label}</span><b>{show(m, m.value(e.values))}</b><span class="place">{own ? `${own.rank}.` : ''}</span>
              <Strip metric={m} list={pool.list} picked={[{ entity: e, color: 'var(--accent)' }]} />
            </button>
          );
        })}
      </div>
      {kind !== 'scorers' && <Career id={e.id} league={league} pool={pool} onCompare={compare} />}
      {cells && <section><h2>Schusskarte</h2><ShotMap cells={cells} label={e.name} /></section>}
      {metric && <MetricSheet metric={metric} list={pool.list} league={league} own={e.team} onClose={() => setMetric(null)} />}
    </div>
  );
}
