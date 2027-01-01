import { useState } from 'preact/hooks';
import { fixtures, type Fixture } from '../lib/table';
import { month } from '../lib/format';
import { calendarUrl } from '../lib/subscribe';
import { Empty, isLive, MatchRow, Segments } from '../ui/parts';
import type { ViewProps } from './Team';

/** Die letzte Wahl je Verein, damit „Zurück“ vom Spiel wieder in derselben Liste landet. */
const chosen = new Map<string, 'next' | 'done'>();

export function Matches({ slug, leagues }: ViewProps) {
  const list = fixtures(leagues, slug);
  const next = [...list.filter((f) => isLive(f.match)), ...list.filter((f) => f.match.status === 'scheduled')];
  const moved = list.filter((f) => f.match.status === 'postponed');
  const done = list.filter((f) => f.match.status === 'final').reverse();
  const [which, setWhich] = useState<'next' | 'done'>(chosen.get(slug) ?? (next.length ? 'next' : 'done'));
  if (!list.length) return <Empty title="Noch kein Spielplan" />;
  const groups = new Map<string, Fixture[]>();
  for (const f of which === 'next' ? next : done) groups.set(month(f.match.utc), [...(groups.get(month(f.match.utc)) ?? []), f]);
  if (which === 'next' && moved.length) groups.set('Termin offen', moved);
  return (
    <>
      <Segments label="Spiele" value={which} onChange={(w) => { chosen.set(slug, w); setWhich(w); }} options={[{ value: 'next', label: 'Kommend' }, { value: 'done', label: 'Ergebnisse' }]} />
      {[...groups].map(([name, ms], i) => (
        <section key={name}><div class="month"><h3>{name}</h3>{which === 'next' && i === 0 && <a class="text-button" href={calendarUrl(slug)}>Kalender abonnieren</a>}</div><div class="list">{ms.map((f) => <MatchRow key={f.match.id} {...f} own={slug} />)}</div></section>
      ))}
    </>
  );
}
