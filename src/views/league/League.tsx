import { useEffect, useState } from 'preact/hooks';
import { hasTree, roundOf } from '../../lib/cup';
import { day } from '../../lib/format';
import { isRegular } from '../../lib/table';
import type { League, Match } from '../../lib/types';
import { back, gameUrl } from '../../router';
import { refresh, useStore, watch } from '../../store';
import { Icon } from '../../ui/icons';
import { Empty, Menu, Segments } from '../../ui/parts';
import { Pull } from '../../ui/Pull';
import { Pairing } from '../cup/Pairing';
import { Forecast } from '../Forecast';
import { Bracket, Standings } from '../Table';
import './league.css';

type View = 'table' | 'end' | 'knockout' | 'games';
/** Die letzte Wahl je Liga, damit „Zurück“ wieder dort landet. */
const chosen = new Map<string, View>();
const rounds = new Map<string, string>();

/** Ein Wettbewerb ohne Blick durch die Brille eines Vereins: Tabelle und Spiele. */
export function LeaguePage({ id }: { id: string }) {
  const s = useStore();
  const loaded = !!s.index;
  const entry = s.index?.leagues.find((l) => l.key === id);
  const league = s.leagues[id];
  useEffect(() => (entry ? watch(id) : undefined), [id, loaded]);
  return (
    <>
      <header class="plain-bar"><div>
        <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
        <h1>{entry?.name}</h1>
      </div></header>
      <Pull at={league?.updatedAt} />
      <main class="page league">
        {league ? <Views league={league} />
          : s.index && !entry ? <Empty title="Liga nicht gefunden" />
          : s.error && <Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty>}
      </main>
    </>
  );
}

function Views({ league }: { league: League }) {
  const knockout = hasTree(league);
  const table = !knockout || league.matches.some((m) => isRegular(m));
  const options: { value: View; label: string }[] = [
    ...(table ? [{ value: 'table' as const, label: league.cup ? 'Ligaphase' : 'Tabelle' }] : []),
    ...(knockout ? [{ value: 'knockout' as const, label: league.stages ? 'Turnier' : league.cup ? 'K.-o.' : 'Playoffs' }] : []),
    ...(league.forecast ? [{ value: 'end' as const, label: 'Prognose' }] : []),
    { value: 'games', label: 'Spiele' },
  ];
  const [view, setView] = useState<View>(chosen.get(league.key) ?? (table ? 'table' : 'knockout'));
  return (
    <>
      <Segments label="Ansicht" value={view} onChange={(v) => { chosen.set(league.key, v); setView(v); }} options={options} />
      {view === 'end' ? <Forecast slug="" league={league} />
        : <div class="below-segments">{view === 'table' ? <Standings slug="" league={league} /> : view === 'knockout' ? <Bracket slug="" league={league} /> : <Games league={league} />}</div>}
    </>
  );
}

/** Spiele eines Spieltags. Es beginnt mit dem, der zeitlich am nächsten liegt. */
function Games({ league }: { league: League }) {
  const s = useStore();
  const all = new Map<string, Match[]>();
  // Die NHL kennt keine Spieltage, dort steht jeder Tag für sich.
  const part = (m: Match) => (m.roundName ? roundOf(m) : day(m.utc, true));
  for (const m of league.matches) all.set(part(m), [...(all.get(part(m)) ?? []), m]);
  const names = [...all.keys()];
  const now = Date.now();
  const near = league.matches.filter((m) => m.status !== 'postponed').reduce<Match | null>((a, b) => (a && Math.abs(Date.parse(a.utc) - now) <= Math.abs(Date.parse(b.utc) - now) ? a : b), null);
  const [name, setName] = useState(rounds.get(league.key) ?? (near ? part(near) : names[0]));
  const pick = (n: string) => { rounds.set(league.key, n); setName(n); };
  if (!near) return <Empty title="Noch kein Spielplan" />;
  const at = names.indexOf(name);
  const days = new Map<string, Match[]>();
  for (const m of [...(all.get(name) ?? [])].sort((a, b) => a.utc.localeCompare(b.utc))) { const d = m.status === 'postponed' ? 'Termin offen' : day(m.utc, true); days.set(d, [...(days.get(d) ?? []), m]); }
  const step = (by: number, label: string) => <button type="button" class="icon-button" disabled={!names[at + by]} aria-label={label} onClick={() => pick(names[at + by])}><Icon name={by < 0 ? 'back' : 'chevron'} size={18} /></button>;
  return (
    <>
      <div class="rounds">{step(-1, 'Vorherige Runde')}<Menu label="Runde" value={name} onChange={pick} options={names.map((n) => ({ value: n, label: n }))} />{step(1, 'Nächste Runde')}</div>
      {[...days].map(([d, list]) => (
        <section key={d}>{d !== name && <h3>{d}</h3>}<div class="list">{list.map((m) => <Pairing key={m.id} match={m} cup={league} href={gameUrl(s.followed.includes(m.away) ? m.away : m.home, m.id)} />)}</div></section>
      ))}
    </>
  );
}
