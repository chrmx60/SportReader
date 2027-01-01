import { useEffect, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { ranking, show, type Entity, type Metric } from '../../lib/metrics';
import { isItem, resolveId } from '../../lib/lookup';
import { Logo, Menu, Sheet } from '../../ui/parts';
import { Career } from './Career';
import { groupsOf, teamIn, type Pool, type Rich } from './data';
import { MetricSheet } from './MetricSheet';
import { ShotMap } from './ShotMap';
import { Strip } from './Strip';
import type { CompareKind } from './PlayerStats';

const POS = { G: 'Tor', D: 'Abwehr', F: 'Sturm' };
const age = (born: string) => { const b = new Date(born), n = new Date(); return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); };

export function PlayerSheet({ entity: e, kind, league, rich, pool, year, onClose, onCompare }: { entity: Entity; kind: CompareKind; league: League; rich: Rich | null; pool: Pool; year: number | null; onClose: () => void; onCompare: (ids: string[]) => void }) {
  const groups = groupsOf(pool.metrics);
  const [group, setGroup] = useState(groups[0]);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [profile, setProfile] = useState(false);
  // Wer nur in früheren Saisons gespielt hat, hat oft kein Profil.
  useEffect(() => { let on = true; resolveId(e.id).then((id) => on && setProfile(isItem(id))); return () => { on = false; }; }, [e.id]);
  const p = rich?.players.find((x) => x.id === e.id);
  const team = teamIn(league, e.team);
  const cells = kind === 'skaters' ? rich?.shots.p[e.id] : undefined;
  const facts = p ? [POS[p.pos], p.no != null && `Nr. ${p.no}`, p.born && `${age(p.born)} Jahre`].filter(Boolean).join(', ') : team?.name;
  return (
    <Sheet title={e.name} onClose={onClose}>
      <div class="player-id"><Logo team={team} size={44} /><span>{facts}</span><span class="player-actions">{profile && <a class="text-button" href={`#/spieler/${e.id}`}>Profil</a>}<button type="button" class="text-button" onClick={() => onCompare([year ? `${e.id}@${year}` : e.id])}>Vergleichen</button></span></div>
      <div>
        {groups.length > 1 && <Menu label="Bereich" value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: g }))} />}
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
      </div>
      {kind !== 'scorers' && <Career id={e.id} league={league} pool={pool} onCompare={onCompare} />}
      {cells && <section><h2>Schusskarte</h2><ShotMap cells={cells} label={e.name} /></section>}
      {metric && <MetricSheet metric={metric} list={pool.list} league={league} own={e.team} onClose={() => setMetric(null)} />}
    </Sheet>
  );
}
