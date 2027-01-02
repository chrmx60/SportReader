import { aftermath, foul, sentence, type GameFile, type GameGoal, type Penalty, type Extra } from '../../lib/game';
import { resumes } from '../../lib/live';
import type { Now } from '../../lib/phase';
import type { Side } from '../../lib/types';

const KIND = { EN: 'ins leere Tor', PS: 'Penalty', PP: 'Überzahl', SH: 'Unterzahl' };
const EXTRA = { timeout: 'Auszeit', in: 'im Tor', back: 'wieder im Tor', out: 'geht raus', hit: 'trifft', miss: 'vergibt' };
type Entry = { time: number; side: Side; goal?: GameGoal & { score: string }; penalty?: Penalty; extra?: Extra; /** derselbe Torhüter kehrt zurück */ back?: boolean };
const part = (t: number) => (t > 3900 ? 4 : t > 3600 ? 3 : Math.max(0, Math.ceil(t / 1200) - 1));
const PARTS = ['1. Drittel', '2. Drittel', '3. Drittel', 'Verlängerung', 'Penaltyschießen'];

/** Tore, Strafen und der Rest des Geschehens. Während des Spiels steht das Neueste oben, danach der Reihe nach. */
export function Ticker({ game, live, now }: { game: GameFile; live: boolean; now?: Now }) {
  const at = [0, 0];
  const list: Entry[] = [
    ...game.goals.map((g) => { at[g.side === 'home' ? 0 : 1]++; return { time: g.time, side: g.side, goal: { ...g, score: `${at[0]}:${at[1]}` } }; }),
    ...(game.penalties ?? []).map((p) => ({ time: p.time, side: p.side, penalty: p })),
    ...(game.more ?? []).map((e) => ({ time: e.time, side: e.side, extra: e })),
  ].sort((a, b) => a.time - b.time);
  const pause = live ? now?.pause : null;
  const out: Partial<Record<Side, boolean>> = {};
  for (const e of list) {
    if (e.extra?.kind === 'out') out[e.side] = true;
    if (e.extra?.kind === 'in') { e.back = out[e.side]; out[e.side] = false; }
  }
  if (!list.length && !pause) return null;
  const groups = PARTS.map((name, i) => ({ name, entries: list.filter((e) => part(e.time) === i) })).filter((g) => g.entries.length);
  if (live) { groups.reverse(); for (const g of groups) g.entries.reverse(); }
  return (
    <section><h2>Ticker</h2>
      {pause && <p class="break"><b>{now!.text}</b><span>{resumes(pause)}</span></p>}
      {groups.map((g) => (
      <div key={g.name} class="ticker"><h3>{g.name}</h3><ol class="goals-list">{g.entries.map((e, i) => <Line key={i} e={e} />)}</ol></div>
    ))}</section>
  );
}

function Line({ e }: { e: Entry }) {
  const { goal, penalty, extra } = e;
  const reason = penalty && foul(penalty.code);
  return (
    <li class={`${e.side}${goal ? ' goal' : ''}`}>
      <span class="minute">{e.time > 3900 ? '' : `${Math.max(1, Math.ceil(e.time / 60))}′`}</span>
      <span class="who">
        {goal && <><b>{goal.by?.name ?? 'Unbekannt'}</b>{goal.kind && <small> {KIND[goal.kind]}</small>}{goal.assists.length > 0 && <small class="assists">{goal.assists.join(', ')}</small>}</>}
        {penalty && <>{penalty.by?.name ?? 'Bankstrafe'}<small class="assists">{[sentence(penalty), reason].filter(Boolean).join(', ')}</small>{aftermath(penalty) && <small class="assists">{aftermath(penalty)}</small>}</>}
        {extra && (extra.kind === 'timeout' ? EXTRA.timeout
          : extra.kind === 'out' ? <>Leeres Tor{extra.name && <small class="assists">{extra.name} {EXTRA.out}</small>}</>
          : <>{extra.name}<small class="assists">{EXTRA[e.back ? 'back' : extra.kind]}</small></>)}
      </span>
      <span class="score">{goal?.score ?? (penalty ? <i class="card" aria-label="Strafe" /> : '')}</span>
    </li>
  );
}
