import { useMemo, useState } from 'preact/hooks';
import './stats.css';
import { switchTab, teamUrl } from '../router';
import { counts, matchesOf } from '../lib/table';
import { Empty, Segments } from '../ui/parts';
import type { ViewProps } from './Team';
import { scorerPool, useRich } from './stats/data';
import { TeamStats } from './stats/TeamStats';
import { PlayerStats } from './stats/PlayerStats';
import { Compare, prepare } from './stats/Compare';

type Part = 'team' | 'players' | 'compare';
/* Bleibt beim Wechsel der Tabs stehen. */
const memory = new Map<string, Part>();

/** Vergleich im Verein öffnen, auch von der Spielerseite aus. */
export function openCompare(slug: string, league: string, kind: 'skaters' | 'goalies' | 'scorers', ids: string[]) {
  prepare(league, kind, ids);
  memory.set(slug, 'compare');
  switchTab(teamUrl(slug, 'statistik'));
}

export function Stats({ slug, league }: ViewProps) {
  const rich = useRich(league);
  const scorers = useMemo(() => (rich === null ? scorerPool(league) : null), [league, rich]);
  const [part, setPart] = useState<Part>(memory.get(slug) ?? 'team');
  const go = (p: Part) => { memory.set(slug, p); setPart(p); };
  if (!matchesOf(league, slug).some(counts)) return <Empty title="Noch keine Statistik" />;
  if (rich === undefined) return null;
  const players = !!rich || !!scorers?.list.length;
  const at = part === 'players' && !players ? 'team' : part;
  return (
    <div class="stats">
      <Segments label="Ansicht" value={at} onChange={go}
        options={[{ value: 'team', label: 'Team' }, ...(players ? [{ value: 'players' as const, label: 'Spieler' }] : []), { value: 'compare', label: 'Vergleich' }]} />
      {at === 'team' && <TeamStats slug={slug} league={league} rich={rich} />}
      {at === 'players' && <PlayerStats slug={slug} league={league} rich={rich} scorers={scorers} />}
      {at === 'compare' && <Compare slug={slug} league={league} rich={rich} scorers={scorers} />}
    </div>
  );
}
