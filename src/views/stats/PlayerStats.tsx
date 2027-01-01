import { useMemo, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { ranking, type Entity, type Kind } from '../../lib/metrics';
import { Icon } from '../../ui/icons';
import { Empty, Logo, Menu, Segments } from '../../ui/parts';
import { goaliePool, groupsOf, skaterPool, teamIn, usePeriod, type Period, type Pool, type Rich } from './data';
import { RankList } from './MetricSheet';
import { PeriodMenu } from './PeriodMenu';
import { PlayerSheet } from './PlayerSheet';

type Show = 'all' | 'F' | 'D' | 'G' | 'lines';
export type CompareKind = 'skaters' | 'goalies' | 'scorers';
const LIMIT = 50;

export function PlayerStats({ slug, league, rich: now, scorers, onCompare }: { slug: string; league: League; rich: Rich | null; scorers: Pool | null; onCompare: (kind: CompareKind, ids: string[]) => void }) {
  const [period, setPeriod] = useState<Period>('all');
  const { rich, split, loading } = usePeriod(league, now, period);
  const [scope, setScope] = useState<'team' | 'league'>('team');
  const [who, setWho] = useState<Show>('all');
  const [chosen, setChosen] = useState<Partial<Record<Kind, string>>>({});
  const [open, setOpen] = useState<Entity | null>(null);
  const pool = useMemo(() => (!rich ? scorers! : who === 'G' ? goaliePool(rich, split) : skaterPool(rich, split, who === 'F' || who === 'D' ? who : undefined)), [rich, scorers, who, split]);
  const metric = pool.metrics.find((m) => m.id === chosen[pool.kind]) ?? pool.metrics[0];
  const rows = ranking(pool.list, metric).filter((r) => scope === 'league' || r.entity.team === slug);
  const kind: CompareKind = !rich ? 'scorers' : who === 'G' ? 'goalies' : 'skaters';
  const short = league.teams.find((t) => t.slug === slug)!.short;
  return (
    <>
      <section>
        <div class="toolbar">
          {rich && <Menu label="Spieler" value={who} onChange={setWho} options={[{ value: 'all', label: 'Feldspieler' }, { value: 'F', label: 'Sturm' }, { value: 'D', label: 'Abwehr' }, { value: 'G', label: 'Tor' }, { value: 'lines', label: 'Reihen' }]} />}
          {rich && <PeriodMenu league={league} value={period} onChange={setPeriod} />}
        </div>
        <Segments label="Umfang" value={scope} onChange={setScope} options={[{ value: 'team', label: short }, { value: 'league', label: 'Ganze Liga' }]} />
        {who !== 'lines' && (
          <div class="toolbar metric-bar">
            <label class="menu">
              <MetricSelect label={metric.label} value={metric.id} pool={pool} onChange={(id) => setChosen({ ...chosen, [pool.kind]: id })} />
              <Icon name="updown" size={14} />
            </label>
          </div>
        )}
        <div class={loading ? 'waiting' : ''}>
        {who === 'lines' && rich ? <Lines rich={rich} league={league} slug={scope === 'team' ? slug : null} />
          : rows.length ? <RankList rows={rows.slice(0, LIMIT)} metric={metric} league={league} own={scope === 'league' ? slug : undefined} plain={scope === 'team'} onPick={setOpen} />
          : <Empty title="Keine Werte" />}
        </div>
      </section>
      {open && <PlayerSheet entity={open} kind={kind} league={league} rich={rich} pool={pool} onClose={() => setOpen(null)} year={/^\d/.test(period) ? Number(period) : null} onCompare={(ids) => { setOpen(null); onCompare(kind, ids); }} />}
    </>
  );
}

/** Systemmenü mit allen Werten, nach Bereich gruppiert. */
export function MetricSelect({ label, value, pool, onChange }: { label: string; value: string; pool: Pool; onChange: (id: string) => void }) {
  return (
    <>
      <span aria-hidden="true">{label}</span>
      <select aria-label="Wert" value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        {groupsOf(pool.metrics).map((g) => <optgroup key={g} label={g}>{pool.metrics.filter((m) => m.group === g).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>)}
      </select>
    </>
  );
}

/** Sturmreihen und Abwehrpaare mit gemeinsamer Zeit bei 5 gegen 5. */
function Lines({ rich, league, slug }: { rich: Rich; league: League; slug: string | null }) {
  const [size, setSize] = useState<'3' | '2'>('3');
  const name = new Map(rich.players.map((p) => [p.id, p.last]));
  const list = Object.entries(rich.stats.lines).filter(([s]) => !slug || s === slug)
    .flatMap(([s, l]) => l.filter((x) => x.ids.length === +size).map((x) => ({ ...x, slug: s }))).sort((a, b) => b.v[0] - a.v[0]).slice(0, slug ? 15 : 30);
  return (
    <>
      <div class="toolbar lines-bar"><Menu label="Art" value={size} onChange={setSize} options={[{ value: '3', label: 'Sturmreihen' }, { value: '2', label: 'Abwehrpaare' }]} /></div>
      <table class="lines">
        <thead><tr><th scope="col"><span class="sr">Spieler</span></th><th scope="col">Min.</th><th scope="col">Corsi</th><th scope="col">Tore</th></tr></thead>
        <tbody>
          {list.map((l) => {
            const [toi, cf, ca, , , gf, ga] = l.v;
            return (
              <tr key={l.ids.join()}>
                <th scope="row"><span>{!slug && <Logo team={teamIn(league, l.slug)} size={28} />}<span>{l.ids.map((i) => name.get(i) ?? '').join(', ')}</span></span></th>
                <td>{Math.round(toi / 60)}</td><td>{cf + ca ? `${Math.round((cf / (cf + ca)) * 100)} %` : '–'}</td><td>{gf}:{ga}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
