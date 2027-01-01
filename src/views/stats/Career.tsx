import { useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { show } from '../../lib/metrics';
import { Icon } from '../../ui/icons';
import { Logo } from '../../ui/parts';
import { seasonName, teamIn, unpack, useCareer, type Pool } from './data';
import { MetricSelect } from './PlayerStats';

/** Ein Wert über alle Saisons in der Liga, älteste links. */
export function Career({ id, league, pool, onCompare }: { id: string; league: League; pool: Pool; onCompare: (ids: string[]) => void }) {
  const career = useCareer(league);
  const [chosen, setChosen] = useState(pool.metrics[0].id);
  const kind = pool.kind === 'k' ? 'k' : 'p';
  const metric = pool.metrics.find((m) => m.id === chosen)!;
  const all = (career?.seasons ?? []).flatMap((s) => { const r = s[kind][id]; return r ? [{ season: s.season, team: r.team, value: metric.value(unpack(career!.cols[kind], r.v, s.xgScale)) }] : []; });
  if (all.length < 2) return null;
  const list = [...all].reverse();
  const values = list.flatMap((s) => (s.value != null && Number.isFinite(s.value) ? [s.value] : []));
  const top = Math.max(0, ...values), low = Math.min(0, ...values), span = top - low || 1;
  const now = career!.seasons[0].season;
  const key = (y: number) => (y === now ? id : `${id}@${y}`);
  return (
    <section>
      <h2>Verlauf</h2>
      <label class="menu"><MetricSelect label={metric.label} value={chosen} pool={pool} onChange={setChosen} /><Icon name="updown" size={14} /></label>
      <ol class="career">
        {list.map((s) => (
          <li key={s.season}>
            <b>{show(metric, s.value)}</b>
            <span class="bar-box" aria-hidden="true"><i class={s.season === now ? 'now' : ''} style={{ height: `${(Math.abs(s.value ?? 0) / span) * 100}%`, bottom: `${((s.value ?? 0) < 0 ? (s.value! - low) / span : -low / span) * 100}%` }} /></span>
            <Logo team={teamIn(league, s.team)} slug={s.team} size={24} />
            <small>{seasonName(s.season)}</small>
          </li>
        ))}
      </ol>
      <button type="button" class="big-button" onClick={() => onCompare([key(all[0].season), key(all[1].season)])}>{all[0].season === now ? 'Mit Vorjahr vergleichen' : 'Letzte zwei Saisons vergleichen'}</button>
    </section>
  );
}
