import { useMemo, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { ranking, show, SCORER, type Entity, type Metric } from '../../lib/metrics';
import { standings } from '../../lib/table';
import { Icon } from '../../ui/icons';
import { Logo, Menu, Sheet } from '../../ui/parts';
import { goaliePool, groupsOf, seasonName, skaterPool, teamIn, teamPool, useCareer, usePeriod, useSeasons, type Period, type Pool, type Rich } from './data';
import type { Numbers } from './PlayerNumbers';
import { MetricSheet } from './MetricSheet';
import { Scatter } from './Scatter';
import { PeriodMenu } from './PeriodMenu';
import { Strip } from './Strip';

type What = 'teams' | Numbers['kind'];
const MAX = 3;
/* Farbe gehört zum Platz in der Auswahl. Vereinsfarben wären oft nicht zu unterscheiden (Rot gegen Rot). */
const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)'];

/* Auswahl je Liga, eine frühere Saison steht hinter dem @ (del-3410@2024). Bleibt beim Wechsel der Ansicht stehen. */
const picks = new Map<string, string[]>();
const last = new Map<string, What>();
/** Spieler aus der Liste in den Vergleich übernehmen, einzeln neben den bisherigen oder als Paar. */
export function prepare(league: string, what: What, ids: string[]) {
  const key = `${league}/${what}`;
  const now = picks.get(key) ?? [];
  picks.set(key, [...ids, ...now.filter((x) => !ids.includes(x))].slice(0, 2));
  last.set(league, what);
}

export function Compare({ slug, league, rich: now, scorers }: { slug: string; league: League; rich: Rich | null; scorers: Pool | null }) {
  const options: { value: What; label: string }[] = [{ value: 'teams', label: 'Teams' },
    ...(now ? [{ value: 'skaters' as const, label: 'Feldspieler' }, { value: 'goalies' as const, label: 'Torhüter' }] : scorers?.list.length ? [{ value: 'scorers' as const, label: 'Torschützen' }] : [])];
  const [what, setWhat] = useState<What>(last.get(league.key) ?? 'teams');
  const [period, setPeriod] = useState<Period>('all');
  const { rich, split, loading } = usePeriod(league, now, period);
  const [edit, setEdit] = useState<number | null>(null);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [, redraw] = useState(0);
  const poolOf = (r: Rich | null, s: typeof split) => (what === 'teams' ? teamPool(league, r, s) : what === 'scorers' ? scorers! : what === 'goalies' ? goaliePool(r!, s) : skaterPool(r!, s));
  const pool = useMemo(() => poolOf(rich, split), [league, rich, scorers, what, split]);
  const groups = groupsOf(pool.metrics);
  const [chosen, setChosen] = useState('');
  const group = groups.includes(chosen) ? chosen : groups[0];
  const key = `${league.key}/${what}`;

  /** Vorschlag: der eigene Verein gegen den nächsten Gegner, sonst der beste eigene gegen den besten anderen Spieler. */
  const suggestion = (): string[] => {
    if (what === 'teams') {
      if (!slug) return standings(league).slice(0, 2).map((r) => r.slug);
      const next = league.matches.find((m) => m.status === 'scheduled' && (m.home === slug || m.away === slug));
      const other = next ? (next.home === slug ? next.away : next.home) : league.teams.find((t) => t.slug !== slug)!.slug;
      return [slug, other];
    }
    const top = ranking(pool.list, pool.metrics[0]).map((r) => r.entity);
    if (!slug) return top.slice(0, 2).map((e) => e.id);
    return [top.find((e) => e.team === slug), top.find((e) => e.team !== slug)].flatMap((e) => (e ? [e.id] : []));
  };
  let ids = picks.get(key) ?? suggestion();
  if (ids.length < 2) ids = [...new Set([...ids, ...suggestion()])].slice(0, 2);
  const set = (list: string[]) => { picks.set(key, list); redraw((n) => n + 1); };
  const yearOf = (id: string) => Number(id.split('@')[1]) || null;
  const seasons = useSeasons(league, ids.flatMap((id) => yearOf(id) ?? []));
  const resolve = (id: string): Entity => {
    const [plain] = id.split('@'), year = yearOf(id);
    if (!year) return pool.list.find((e) => e.id === id) ?? missing(id, plain, league, rich ?? now);
    const old = seasons.get(year);
    const e = old && poolOf(old, 'all').list.find((x) => x.id === plain);
    return e ? { ...e, id } : missing(id, plain, league, old ?? now);
  };
  const picked = ids.map((id, i) => ({ entity: resolve(id), color: COLORS[i], year: yearOf(id) }));
  const cols = { '--cols': picked.length };

  return (
    <>
      <section>
        <div class="toolbar">
          <Menu label="Was" value={what} onChange={(v) => { last.set(league.key, v); setWhat(v); }} options={options} />
          {what !== 'scorers' && <PeriodMenu league={league} value={period} onChange={setPeriod} />}
        </div>
        <div class="picks" style={cols}>
          {picked.map(({ entity: e, color, year }, i) => (
            <button key={i} type="button" class="pick" onClick={() => setEdit(i)} aria-label={`${e.name}, ändern`}>
              <Logo team={teamIn(league, e.team)} size={44} />
              <span class="pick-name"><i style={{ background: color }} />{e.name}{year && <small>{seasonName(year)}</small>}</span>
            </button>
          ))}
        </div>
        <div class="toolbar">
          {groups.length > 1 && <Menu label="Bereich" value={group} onChange={setChosen} options={groups.map((g) => ({ value: g, label: g }))} />}
          {picked.length < MAX && <button type="button" class="icon-button add" aria-label="Dritten hinzufügen" onClick={() => setEdit(picked.length)}><Icon name="plus" size={20} /></button>}
        </div>
        <div class={`versus${loading ? ' waiting' : ''}`} style={cols}>
          {pool.metrics.filter((m) => m.group === group).map((m) => {
            const values = picked.map((p) => m.value(p.entity.values));
            const real = values.filter((v): v is number => v != null && Number.isFinite(v));
            if (!real.length) return null;
            const best = m.low ? Math.min(...real) : Math.max(...real);
            const tie = real.every((v) => show(m, v) === show(m, best));
            return (
              <button key={m.id} type="button" class="versus-row" onClick={() => setMetric(m)}>
                <span class="label">{m.label}</span>
                <span class="versus-values">{values.map((v, i) => <span key={i} class={!tie && v === best ? 'best' : ''}>{show(m, v)}</span>)}</span>
                <Strip metric={m} list={pool.list} picked={picked} />
              </button>
            );
          })}
        </div>
      </section>
      <Scatter key={what} pool={pool} league={league} picked={picked} full={picked.length >= MAX} onAdd={(id) => set([...ids, id])} />
      {metric && <MetricSheet metric={metric} list={pool.list} league={league} picked={picked} onClose={() => setMetric(null)} />}
      {edit != null && (
        <Picker base={pool} poolOf={(r) => poolOf(r, 'all')} year={edit < ids.length ? yearOf(ids[edit]) : null} league={league} slug={slug} taken={ids} removable={edit < ids.length && ids.length > 2}
          onRemove={() => { set(ids.filter((_, i) => i !== edit)); setEdit(null); }}
          onPick={(id) => { const next = [...ids]; next[edit] = id; set(next); setEdit(null); }} onClose={() => setEdit(null)} />
      )}
    </>
  );
}

/** Im gewählten Zeitraum ohne Einsatz: Name bleibt, Werte fehlen. */
function missing(id: string, plain: string, league: League, rich: Rich | null): Entity {
  const p = rich?.players.find((x) => x.id === plain);
  const t = teamIn(league, plain);
  return { id, name: p?.name ?? t?.short ?? '', team: p?.team ?? t?.slug ?? '', values: {} };
}

function Picker({ base, poolOf, year: start, league, slug, taken, removable, onPick, onRemove, onClose }: { base: Pool; poolOf: (r: Rich) => Pool; year: number | null; league: League; slug: string; taken: string[]; removable: boolean; onPick: (id: string) => void; onRemove: () => void; onClose: () => void }) {
  const years = useCareer(league)?.seasons.slice(1).map((s) => s.season) ?? [];
  const [year, setYear] = useState(start ? String(start) : 'now');
  const old = useSeasons(league, year === 'now' ? [] : [Number(year)]).get(Number(year));
  const pool = year === 'now' ? base : old ? poolOf(old) : { ...base, list: [] };
  const key = (id: string) => (year === 'now' ? id : `${id}@${year}`);
  const teams = pool.kind === 't';
  const clubs = old && year !== 'now' ? old.stats.teams! : league.teams;
  const [team, setTeam] = useState(slug || 'all');
  const [query, setQuery] = useState('');
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const q = plain(query.trim());
  const list = pool.list.filter((e) => !taken.includes(key(e.id)) && (q ? plain(e.name).includes(q) : teams || team === 'all' || e.team === team))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <Sheet title={teams ? 'Team wählen' : 'Spieler wählen'} onClose={onClose}>
      <div>
        {!teams && <input class="search" type="search" placeholder="Name" aria-label="Name" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />}
        <div class="toolbar">
        {!teams && !q && <Menu label="Verein" value={team} onChange={setTeam} options={[{ value: 'all', label: 'Alle Vereine' }, ...clubs.map((t) => ({ value: t.slug, label: t.short }))]} />}
        {years.length > 0 && pool.metrics !== SCORER && <Menu label="Saison" value={year} onChange={setYear} options={[{ value: 'now', label: 'Saison' }, ...years.map((y) => ({ value: String(y), label: seasonName(y) }))]} />}
        </div>
        <div class="list">
          {list.slice(0, 60).map((e) => (
            <button key={e.id} type="button" class="row" onClick={() => onPick(key(e.id))}><Logo team={teamIn(league, e.team)} size={28} /><span class="name">{e.name}</span></button>
          ))}
        </div>
        {q && !list.length && (year === 'now' || old) && <p class="note">Kein Treffer</p>}
      </div>
      {removable && <button type="button" class="big-button" onClick={onRemove}>Aus dem Vergleich entfernen</button>}
    </Sheet>
  );
}
