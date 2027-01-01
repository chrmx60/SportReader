import { useMemo, useState } from 'preact/hooks';
import { num } from '../../lib/format';
import { ranking } from '../../lib/metrics';
import { counts } from '../../lib/table';
import type { League } from '../../lib/types';
import { Empty, Menu, Segments } from '../../ui/parts';
import { Compare } from '../stats/Compare';
import { groupsOf, scorerPool, teamPool, usePeriod, useRich, type Period, type Rich } from '../stats/data';
import { RankList } from '../stats/MetricSheet';
import { PeriodMenu } from '../stats/PeriodMenu';
import { PlayerStats } from '../stats/PlayerStats';
import { Icon } from '../../ui/icons';
import type { LeagueProps } from './League';
import '../stats.css';
import './league.css';

type Part = 'teams' | 'players' | 'compare';
const memory = new Map<string, Part>();

export function LeagueStats({ league }: LeagueProps) {
  const rich = useRich(league);
  const scorers = useMemo(() => (rich === null ? scorerPool(league) : null), [league, rich]);
  const [part, setPart] = useState<Part>(memory.get(league.key) ?? 'teams');
  if (!league.matches.some(counts)) return <Empty title="Noch keine Statistik" />;
  if (rich === undefined) return null;
  const players = !!rich || !!scorers?.list.length;
  const at = part === 'players' && !players ? 'teams' : part;
  return (
    <div class="stats">
      <Segments label="Ansicht" value={at} onChange={(p) => { memory.set(league.key, p); setPart(p); }}
        options={[{ value: 'teams', label: 'Teams' }, ...(players ? [{ value: 'players' as const, label: 'Spieler' }] : []), { value: 'compare', label: 'Vergleich' }]} />
      {at === 'teams' && <><Balance league={league} /><Ranking league={league} rich={rich} /></>}
      {at === 'players' && <PlayerStats slug="" league={league} rich={rich} scorers={scorers} />}
      {at === 'compare' && <Compare slug="" league={league} rich={rich} scorers={scorers} />}
    </div>
  );
}

/** Wie oft gewinnt das Heimteam, und wie viel fällt in einem Spiel? */
function Balance({ league }: { league: League }) {
  const played = league.matches.filter(counts);
  const home = played.filter((m) => m.hs! > m.as!).length, away = played.filter((m) => m.hs! < m.as!).length;
  const draws = played.length - home - away;
  const goals = played.reduce((n, m) => n + m.hs! + m.as!, 0) / played.length;
  const parts = [['Heimsiege', home], ...(draws ? [['Remis', draws]] : []), ['Auswärtssiege', away]] as [string, number][];
  const unit = league.sport === 'basketball' || league.sport === 'american' ? 'Punkte' : 'Tore';
  return (
    <section>
      <h2>{num(goals, unit === 'Punkte' ? 0 : 1)} {unit} pro Spiel</h2>
      <div class="split-bar" aria-hidden="true">{parts.map(([name, n]) => <i key={name} style={{ flex: n }} />)}</div>
      <dl class="split-key">{parts.map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{Math.round((n / played.length) * 100)} %</dd></div>)}</dl>
    </section>
  );
}

/** Alle Vereine nach einem Wert sortiert. */
function Ranking({ league, rich: now }: { league: League; rich: Rich | null }) {
  const [period, setPeriod] = useState<Period>('all');
  const { rich, split, loading } = usePeriod(league, now, period);
  const pool = useMemo(() => teamPool(league, rich, split), [league, rich, split]);
  const [id, setId] = useState('');
  const metric = pool.metrics.find((m) => m.id === id) ?? pool.metrics[0];
  return (
    <section>
      <div class="toolbar">
        {groupsOf(pool.metrics).length > 1 ? (
          <label class="menu"><span aria-hidden="true">{metric.label}</span><Icon name="updown" size={14} />
            <select aria-label="Wert" value={metric.id} onChange={(e) => setId(e.currentTarget.value)}>
              {groupsOf(pool.metrics).map((g) => <optgroup key={g} label={g}>{pool.metrics.filter((m) => m.group === g).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</optgroup>)}
            </select></label>
        ) : <Menu label="Wert" value={metric.id} onChange={setId} options={pool.metrics.map((m) => ({ value: m.id, label: m.label }))} />}
        <PeriodMenu league={league} value={period} onChange={setPeriod} />
      </div>
      <div class={loading ? 'waiting' : ''}><RankList rows={ranking(pool.list, metric)} metric={metric} league={league} /></div>
    </section>
  );
}
