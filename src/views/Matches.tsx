import { useState } from 'preact/hooks';
import type { Match } from '../lib/types';
import { matchesOf } from '../lib/table';
import { month } from '../lib/format';
import { calendarUrl } from '../lib/subscribe';
import { Empty, isLive, MatchRow, Segments } from '../ui/parts';
import { MatchSheet } from '../ui/MatchSheet';
import type { ViewProps } from './Team';

export function Matches({ slug, league }: ViewProps) {
  const list = matchesOf(league, slug);
  const next = [...list.filter(isLive), ...list.filter((m) => m.status === 'scheduled')];
  const moved = list.filter((m) => m.status === 'postponed');
  const done = list.filter((m) => m.status === 'final').reverse();
  const [which, setWhich] = useState<'next' | 'done'>(next.length ? 'next' : 'done');
  const [open, setOpen] = useState<Match | null>(null);
  if (!list.length) return <Empty title="Noch kein Spielplan" />;
  const groups = new Map<string, Match[]>();
  for (const m of which === 'next' ? next : done) groups.set(month(m.utc), [...(groups.get(month(m.utc)) ?? []), m]);
  if (which === 'next' && moved.length) groups.set('Termin offen', moved);
  return (
    <>
      <Segments label="Spiele" value={which} onChange={setWhich} options={[{ value: 'next', label: 'Kommend' }, { value: 'done', label: 'Ergebnisse' }]} />
      {[...groups].map(([name, ms], i) => (
        <section key={name}><div class="month"><h3>{name}</h3>{which === 'next' && i === 0 && <a class="text-button" href={calendarUrl(slug)}>Kalender abonnieren</a>}</div><div class="list">{ms.map((m) => <MatchRow key={m.id} match={m} league={league} own={slug} onOpen={setOpen} />)}</div></section>
      ))}
      {open && <MatchSheet match={open} league={league} own={slug} onClose={() => setOpen(null)} />}
    </>
  );
}
