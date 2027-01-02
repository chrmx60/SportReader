import { useState } from 'preact/hooks';
import { roundOf } from '../../lib/cup';
import { day } from '../../lib/format';
import { nearest, roundNow, roundsOf } from '../../lib/rounds';
import type { Match } from '../../lib/types';
import { Icon } from '../../ui/icons';
import { Empty, Menu } from '../../ui/parts';
import { Pairing } from '../cup/Pairing';
import type { LeagueProps } from './League';
import { useGameUrl } from './Now';
import './league.css';

/** Die letzte Wahl je Liga, damit „Zurück“ wieder dort landet. */
const rounds = new Map<string, string>();

/** Spiele eines Spieltags. Es beginnt mit dem, der zeitlich am nächsten liegt. */
export function LeagueGames({ league }: LeagueProps) {
  const url = useGameUrl();
  // Die NHL kennt keine Spieltage, dort steht jeder Tag für sich.
  const part = (m: Match) => (m.roundName ? roundOf(m) : day(m.utc, true));
  const all = new Map(roundsOf(league.matches, part).map((r) => [r.name, r.matches]));
  const names = [...all.keys()];
  const near = nearest(league.matches);
  const [name, setName] = useState(rounds.get(league.key) ?? (near ? (near.roundName ? roundNow(league) : part(near)) : names[0]));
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
        <section key={d}>{d !== name && <h3>{d}</h3>}<div class="list">{list.map((m) => <Pairing key={m.id} match={m} cup={league} href={url(m)} />)}</div></section>
      ))}
    </>
  );
}
