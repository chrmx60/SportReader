import { useMemo, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import type { Split } from '../../lib/teamstats';
import { ranking, show, type Entity, type Metric } from '../../lib/metrics';
import { Icon } from '../../ui/icons';
import { Logo, Menu, Sheet } from '../../ui/parts';
import { goaliePool, groupsOf, skaterPool, teamPool, type Pool, type Rich } from './data';
import type { CompareKind } from './PlayerStats';
import { MetricSheet } from './MetricSheet';
import { Scatter } from './Scatter';
import { SPLITS } from './TeamStats';
import { Strip } from './Strip';

type What = 'teams' | CompareKind;
const MAX = 3;
/* Farbe gehört zum Platz in der Auswahl. Vereinsfarben wären oft nicht zu unterscheiden (Rot gegen Rot). */
const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)'];

/* Auswahl je Liga, bleibt beim Wechsel der Ansicht stehen. */
const picks = new Map<string, string[]>();
const last = new Map<string, What>();
/** Spieler aus der Liste in den Vergleich übernehmen. */
export function prepare(league: string, what: What, id: string) {
  const key = `${league}/${what}`;
  const now = picks.get(key) ?? [];
  picks.set(key, [id, ...now.filter((x) => x !== id)].slice(0, 2));
  last.set(league, what);
}

export function Compare({ slug, league, rich, scorers }: { slug: string; league: League; rich: Rich | null; scorers: Pool | null }) {
  const options: { value: What; label: string }[] = [{ value: 'teams', label: 'Teams' },
    ...(rich ? [{ value: 'skaters' as const, label: 'Feldspieler' }, { value: 'goalies' as const, label: 'Torhüter' }] : scorers?.list.length ? [{ value: 'scorers' as const, label: 'Torschützen' }] : [])];
  const [what, setWhat] = useState<What>(last.get(league.key) ?? 'teams');
  const [split, setSplit] = useState<Split>('all');
  const [edit, setEdit] = useState<number | null>(null);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [, redraw] = useState(0);
  const pool = useMemo(() => (what === 'teams' ? teamPool(league, rich, split) : what === 'scorers' ? scorers! : what === 'goalies' ? goaliePool(rich!, split) : skaterPool(rich!, split)), [league, rich, scorers, what, split]);
  const groups = groupsOf(pool.metrics);
  const [chosen, setChosen] = useState('');
  const group = groups.includes(chosen) ? chosen : groups[0];
  const key = `${league.key}/${what}`;

  /** Vorschlag: der eigene Verein gegen den nächsten Gegner, sonst der beste eigene gegen den besten anderen Spieler. */
  const suggestion = (): string[] => {
    if (what === 'teams') {
      const next = league.matches.find((m) => m.status === 'scheduled' && (m.home === slug || m.away === slug));
      const other = next ? (next.home === slug ? next.away : next.home) : league.teams.find((t) => t.slug !== slug)!.slug;
      return [slug, other];
    }
    const top = ranking(pool.list, pool.metrics[0]).map((r) => r.entity);
    return [top.find((e) => e.team === slug), top.find((e) => e.team !== slug)].flatMap((e) => (e ? [e.id] : []));
  };
  let ids = picks.get(key) ?? suggestion();
  if (ids.length < 2) ids = [...new Set([...ids, ...suggestion()])].slice(0, 2);
  const set = (list: string[]) => { picks.set(key, list); redraw((n) => n + 1); };
  const picked = ids.map((id, i) => ({ entity: pool.list.find((e) => e.id === id) ?? missing(id, rich), color: COLORS[i] }));
  const cols = { '--cols': picked.length };

  return (
    <>
      <section>
        <div class="toolbar">
          <Menu label="Was" value={what} onChange={(v) => { last.set(league.key, v); setWhat(v); }} options={options} />
          {what !== 'scorers' && <Menu label="Zeitraum" value={split} onChange={setSplit} options={SPLITS} />}
        </div>
        <div class="picks" style={cols}>
          {picked.map(({ entity: e, color }, i) => (
            <button key={i} type="button" class="pick" onClick={() => setEdit(i)} aria-label={`${e.name}, ändern`}>
              <Logo team={league.teams.find((t) => t.slug === e.team)} size={44} />
              <span class="pick-name"><i style={{ background: color }} />{e.name}</span>
            </button>
          ))}
        </div>
        <div class="toolbar">
          {groups.length > 1 && <Menu label="Bereich" value={group} onChange={setChosen} options={groups.map((g) => ({ value: g, label: g }))} />}
          {picked.length < MAX && <button type="button" class="icon-button add" aria-label="Dritten hinzufügen" onClick={() => setEdit(picked.length)}><Icon name="plus" size={20} /></button>}
        </div>
        <div class="versus" style={cols}>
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
      {metric && <MetricSheet metric={metric} list={pool.list} league={league} own={slug} onClose={() => setMetric(null)} />}
      {edit != null && (
        <Picker pool={pool} league={league} slug={slug} taken={ids} removable={edit < ids.length && ids.length > 2}
          onRemove={() => { set(ids.filter((_, i) => i !== edit)); setEdit(null); }}
          onPick={(id) => { const next = [...ids]; next[edit] = id; set(next); setEdit(null); }} onClose={() => setEdit(null)} />
      )}
    </>
  );
}

/** Im gewählten Zeitraum ohne Einsatz: Name bleibt, Werte fehlen. */
function missing(id: string, rich: Rich | null): Entity {
  const p = rich?.players.find((x) => x.id === id);
  return { id, name: p?.name ?? '', team: p?.team ?? '', values: {} };
}

function Picker({ pool, league, slug, taken, removable, onPick, onRemove, onClose }: { pool: Pool; league: League; slug: string; taken: string[]; removable: boolean; onPick: (id: string) => void; onRemove: () => void; onClose: () => void }) {
  const teams = pool.kind === 't';
  const [team, setTeam] = useState(slug);
  const [query, setQuery] = useState('');
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const q = plain(query.trim());
  const list = pool.list.filter((e) => !taken.includes(e.id) && (q ? plain(e.name).includes(q) : teams || team === 'all' || e.team === team))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return (
    <Sheet title={teams ? 'Team wählen' : 'Spieler wählen'} onClose={onClose}>
      <div>
        {!teams && <input class="search" type="search" placeholder="Name" aria-label="Name" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />}
        {!teams && !q && <Menu label="Verein" value={team} onChange={setTeam} options={[{ value: 'all', label: 'Alle Vereine' }, ...league.teams.map((t) => ({ value: t.slug, label: t.short }))]} />}
        <div class="list">
          {list.slice(0, 60).map((e) => (
            <button key={e.id} type="button" class="row" onClick={() => onPick(e.id)}><Logo team={league.teams.find((t) => t.slug === e.team)} size={28} /><span class="name">{e.name}</span></button>
          ))}
        </div>
        {q && !list.length && <p class="note">Kein Treffer</p>}
      </div>
      {removable && <button type="button" class="big-button" onClick={onRemove}>Aus dem Vergleich entfernen</button>}
    </Sheet>
  );
}
