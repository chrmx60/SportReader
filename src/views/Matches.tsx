import { useState } from 'preact/hooks';
import type { League, Match } from '../lib/types';
import { matchesOf } from '../lib/table';
import { month } from '../lib/format';
import { leagueOf, useStore } from '../store';
import { Empty, isLive, MatchRow } from '../ui/parts';
import { MatchSheet } from '../ui/MatchSheet';

function Months({ list, league, own, onOpen }: { list: Match[]; league: League; own: string; onOpen: (m: Match) => void }) {
  const groups = new Map<string, Match[]>();
  for (const m of list) groups.set(month(m.utc), [...(groups.get(month(m.utc)) ?? []), m]);
  return <>{[...groups].map(([name, ms]) => (
    <section key={name}>
      <h3>{name}</h3>
      <div class="list">{ms.map((m) => <MatchRow key={m.id} match={m} league={league} own={own} onOpen={onOpen} />)}</div>
    </section>
  ))}</>;
}

export function Matches() {
  const s = useStore();
  const league = leagueOf(s, s.active);
  const [open, setOpen] = useState<Match | null>(null);
  const [all, setAll] = useState(false);
  if (!league) return null;
  const list = matchesOf(league, s.active);
  const live = list.filter(isLive);
  const next = list.filter((m) => m.status === 'scheduled');
  const moved = list.filter((m) => m.status === 'postponed');
  const done = list.filter((m) => m.status === 'final').reverse();
  if (!list.length) return <Empty title="Noch kein Spielplan">Sobald die Liga die Termine veröffentlicht, stehen sie hier.</Empty>;
  return (
    <div class="columns">
      <div>
        <h2>{next.length || live.length ? 'Kommende Spiele' : 'Saison beendet'}</h2>
        {live.length > 0 && <div class="list">{live.map((m) => <MatchRow key={m.id} match={m} league={league} onOpen={setOpen} />)}</div>}
        <Months list={all ? next : next.slice(0, 5)} league={league} own={s.active} onOpen={setOpen} />
        {!all && next.length > 5 && <button type="button" class="text-button more" onClick={() => setAll(true)}>Alle {next.length} Spiele anzeigen</button>}
        {moved.length > 0 && <section><h3>Neuer Termin offen</h3><div class="list">{moved.map((m) => <MatchRow key={m.id} match={m} league={league} onOpen={setOpen} />)}</div></section>}
      </div>
      <div>
        <h2>Ergebnisse</h2>
        {done.length ? <Months list={done} league={league} own={s.active} onOpen={setOpen} /> : <p class="note">Noch kein Spiel absolviert.</p>}
      </div>
      {open && <MatchSheet match={open} league={league} onClose={() => setOpen(null)} />}
    </div>
  );
}
