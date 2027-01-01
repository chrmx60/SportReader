import { useMemo, useState } from 'preact/hooks';
import type { League, Match } from '../../lib/types';
import { counts, matchesOf, outcome, streak } from '../../lib/table';
import type { Split } from '../../lib/teamstats';
import { ranking, show, type Metric } from '../../lib/metrics';
import { Menu, Result, Segments } from '../../ui/parts';
import { MatchSheet } from '../../ui/MatchSheet';
import { RankChart } from '../../ui/RankChart';
import { groupsOf, teamPool, type Rich } from './data';
import { MetricSheet } from './MetricSheet';
import { ShotMap } from './ShotMap';

export const SPLITS: { value: Split; label: string }[] = [{ value: 'all', label: 'Saison' }, { value: 'home', label: 'Heim' }, { value: 'away', label: 'Auswärts' }, { value: 'last10', label: 'Letzte zehn' }];

export function TeamStats({ slug, league, rich }: { slug: string; league: League; rich: Rich | null }) {
  const [split, setSplit] = useState<Split>('all');
  const [match, setMatch] = useState<Match | null>(null);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [against, setAgainst] = useState<'t' | 'a'>('t');
  const pool = useMemo(() => teamPool(league, rich, split), [league, rich, split]);
  const groups = groupsOf(pool.metrics);
  const [group, setGroup] = useState(groups[0]);
  const played = matchesOf(league, slug).filter(counts);
  const run = streak(league, slug)!;
  const word = { S: ['Sieg', 'Siege'], N: ['Niederlage', 'Niederlagen'], U: ['Unentschieden', 'Unentschieden'], ungeschlagen: ['Spiel ungeschlagen', 'Spiele ungeschlagen'], sieglos: ['Spiel sieglos', 'Spiele sieglos'] }[run.kind];
  const rows = pool.metrics.filter((m) => m.group === group).map((m) => ({ m, own: ranking(pool.list, m).find((r) => r.entity.id === slug) })).filter((r) => r.own);
  const cells = rich?.shots[against][slug];
  return (
    <>
      <section><h2>Tabellenplatz</h2><RankChart key={slug} league={league} slug={slug} />
        <div class="row form">
          <span>{run.count} {word[run.count === 1 ? 0 : 1]}</span>
          <span class="results">{played.slice(-5).map((m) => <button key={m.id} type="button" onClick={() => setMatch(m)}><Result o={outcome(m, slug)} /></button>)}</span>
        </div>
      </section>
      <section>
        <div class="toolbar">
          <Menu label="Bereich" value={group} onChange={setGroup} options={groups.map((g) => ({ value: g, label: g }))} />
          <Menu label="Zeitraum" value={split} onChange={setSplit} options={SPLITS} />
        </div>
        <div class="list values">
          {rows.map(({ m, own }) => (
            <button key={m.id} type="button" class="row" onClick={() => setMetric(m)}>
              <span class="label">{m.label}</span><b>{show(m, own!.value)}</b><span class="place">{own!.rank}.</span>
            </button>
          ))}
        </div>
      </section>
      {cells && (
        <section>
          <h2>Schusskarte</h2>
          <Segments label="Schusskarte" value={against} onChange={setAgainst} options={[{ value: 't', label: 'Eigene' }, { value: 'a', label: 'Gegner' }]} />
          <ShotMap cells={cells} label="Schusskarte" />
        </section>
      )}
      {rich && <p class="note source">Spieldaten: <a href="https://www.penny-del.org/statistik" target="_blank" rel="noopener">PENNY DEL</a></p>}
      {match && <MatchSheet match={match} league={league} own={slug} onClose={() => setMatch(null)} />}
      {metric && <MetricSheet metric={metric} list={pool.list} league={league} own={slug} onClose={() => setMetric(null)} />}
    </>
  );
}
