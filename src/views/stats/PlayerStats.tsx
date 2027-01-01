import { useMemo, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { ranking, type Kind } from '../../lib/metrics';
import { playerUrl } from '../../router';
import { teamOf, useStore } from '../../store';
import { Icon } from '../../ui/icons';
import { Empty, Logo, Menu, Segments, Sheet } from '../../ui/parts';
import { goaliePool, groupsOf, seasonName, skaterPool, teamIn, usePeriod, type Period, type Pool, type Rich } from './data';
import { RankList } from './MetricSheet';
import { PeriodMenu, SPLITS } from './PeriodMenu';

type Show = 'all' | 'F' | 'D' | 'G' | 'lines';
const WHO: { value: Show; label: string }[] = [{ value: 'all', label: 'Feldspieler' }, { value: 'F', label: 'Sturm' }, { value: 'D', label: 'Abwehr' }, { value: 'G', label: 'Tor' }, { value: 'lines', label: 'Reihen' }];
interface View { period: Period; scope: 'team' | 'league'; who: Show; chosen: Partial<Record<Kind, string>> }
/* Bleibt stehen, wenn man einen Spieler öffnet und zurückkommt. */
const kept = new Map<string, View>();
const LIMIT = 50;

export function PlayerStats({ slug, league, rich: now, scorers}: { slug: string; league: League; rich: Rich | null; scorers: Pool | null }) {
  const s = useStore();
  const [view, setView] = useState<View>(kept.get(slug) ?? { period: 'all', scope: 'team', who: 'all', chosen: {} });
  const change = (part: Partial<View>) => { const next = { ...view, ...part }; kept.set(slug, next); setView(next); };
  const { period, who, chosen } = view;
  const scope = slug ? view.scope : 'league'; // ohne Verein ist es die Seite der Liga
  const { rich, split, loading } = usePeriod(league, now, period);
  const [filter, setFilter] = useState(false);
  const pool = useMemo(() => (!rich ? scorers! : who === 'G' ? goaliePool(rich, split) : skaterPool(rich, split, who === 'F' || who === 'D' ? who : undefined)), [rich, scorers, who, split]);
  const metric = pool.metrics.find((m) => m.id === chosen[pool.kind]) ?? pool.metrics[0];
  const rows = ranking(pool.list, metric).filter((r) => scope === 'league' || r.entity.team === slug);
  const year = /^\d/.test(period) ? period : undefined;
  const active = [who !== 'all' && WHO.find((w) => w.value === who)!.label, period !== 'all' && (year ? seasonName(Number(year)) : SPLITS.find((x) => x.value === period)!.label)].filter(Boolean).join(', ');
  const short = league.teams.find((t) => t.slug === slug)?.short;
  return (
    <>
      <section>
        {short && <Segments label="Umfang" value={scope} onChange={(x) => change({ scope: x })} options={[{ value: 'team', label: short }, { value: 'league', label: 'Ganze Liga' }]} />}
        <div class="toolbar">
          {who === 'lines' ? <span /> : (
            <label class="menu">
              <MetricSelect label={metric.label} value={metric.id} pool={pool} onChange={(id) => change({ chosen: { ...chosen, [pool.kind]: id } })} />
              <Icon name="updown" size={14} />
            </label>
          )}
          {rich && <button type="button" class="filter-button" onClick={() => setFilter(true)}>{active || <span class="sr">Filter</span>}<Icon name="filter" size={20} /></button>}
        </div>
        <div class={loading ? 'waiting' : ''}>
        {who === 'lines' && rich ? <Lines rich={rich} league={league} slug={scope === 'team' ? slug : null} />
          : rows.length ? <RankList rows={rows.slice(0, LIMIT)} metric={metric} league={league} own={scope === 'league' && slug ? slug : undefined} plain={scope === 'team'} onPick={(e) => { location.hash = playerUrl(teamOf(s, e.team) ? e.team : slug, e.id, year); }} />
          : <Empty title="Keine Werte" />}
        </div>
      </section>
      {filter && (
        <Sheet title="Filter" fit onClose={() => setFilter(false)}>
          <div class="list filters">
            <div class="row"><span>Spieler</span><Menu label="Spieler" value={who} onChange={(x) => change({ who: x })} options={WHO} /></div>
            <div class="row"><span>Zeitraum</span><PeriodMenu league={league} value={period} onChange={(x) => change({ period: x })} /></div>
          </div>
          {active && <button type="button" class="big-button" onClick={() => change({ who: 'all', period: 'all' })}>Zurücksetzen</button>}
        </Sheet>
      )}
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
