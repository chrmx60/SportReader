import { useState } from 'preact/hooks';
import { surname } from '../../lib/format';
import type { Draw, DrawMatch, DrawPlayer } from '../../lib/series';
import type { Team } from '../../lib/types';
import { Logo, Menu, Segments } from '../../ui/parts';
import { Tree, type TreeSide } from '../../ui/Tree';
import '../cup/cup.css';

/** Ohne Flagge treten Spielerinnen und Spieler aus Russland und Belarus an. */
const asTeam = (p: DrawPlayer, i: number): Team => ({ slug: String(i), name: p.name, short: p.name, code: p.short ?? surname(p.name), flag: p.flag ?? 'neutral', colors: [] });
const won = (m: DrawMatch, side: 0 | 1) => m.sets.filter((s) => s[side]! > s[1 - side]!).length;

/** Turnierbaum ab dem Achtelfinale, alle Runden als Liste. */
export function DrawView({ draw }: { draw: Draw }) {
  const { rounds, players } = draw;
  const teams = players.map(asTeam);
  const known = (m: DrawMatch | null) => !!m && m.p.some((i) => i >= 0);
  // Die Runde, in der gerade gespielt wird, am Ende das Finale
  const at = rounds.findIndex((r) => r.matches.some((m) => m && m.win == null));
  const late = rounds.filter((r) => r.matches.length <= 8);
  const [view, setView] = useState<'tree' | 'list'>(late[0].matches.some(known) ? 'tree' : 'list');
  const [round, setRound] = useState(rounds[at < 0 ? rounds.length - 1 : at].name);
  const list = rounds.find((r) => r.name === round)!.matches;

  const side = (m: DrawMatch | null, k: 0 | 1): TreeSide => {
    const i = m?.p[k] ?? -1;
    return { id: `${i}`, team: teams[i], value: m?.sets.length ? String(won(m, k)) : '', on: m?.win == null || m.win === k, label: teams[i]?.name ?? 'Offen' };
  };
  return (
    <section>
      <Segments label="Ansicht" value={view} onChange={setView} options={[{ value: 'tree', label: 'Turnierbaum' }, { value: 'list', label: 'Begegnungen' }]} />
      {view === 'tree' ? (
        <div class="below-segments draw-tree"><Tree names rounds={late.map((r, k) => ({
          name: r.name,
          cells: r.matches.map((m, i) => ({ key: `${k}-${i}`, next: k + 1 < late.length ? i >> 1 : -1, into: (i % 2) as 0 | 1, sides: [side(m, 0), side(m, 1)] as [TreeSide, TreeSide] })),
        }))} /></div>
      ) : (
        <>
          <div class="toolbar below-segments"><Menu label="Runde" value={round} onChange={setRound} options={[...rounds].reverse().map((r) => ({ value: r.name, label: r.name }))} /></div>
          <div class="list draw-list">{list.map((m, i) => known(m) && <Row key={i} match={m!} players={players} teams={teams} />)}</div>
          {!list.some(known) && <p class="event-place">Noch keine Begegnungen</p>}
        </>
      )}
    </section>
  );
}

function Row({ match: m, players, teams }: { match: DrawMatch; players: DrawPlayer[]; teams: Team[] }) {
  return (
    <div class="row pairing">
      <span class="teams">
        {([0, 1] as const).map((k) => {
          const t = teams[m.p[k]], seed = players[m.p[k]]?.seed;
          return (
            <span key={k} class={`side${m.win === k ? ' won' : m.win != null ? ' lost' : ''}${t ? '' : ' open'}`}>
              {t && <Logo team={t} size={24} />}<span class="name">{t?.name ?? 'Offen'}{seed && <small class="seed-no"> {seed}</small>}</span>
              <span class="sets">{m.note && m.win === 1 - k && <small>{m.note}</small>}{m.sets.map((s, i) => (
                <span key={i} class={s[k]! > s[1 - k]! ? 'on' : ''}>{s[k]}{s[2] != null && s[k]! < s[1 - k]! && <sup>{s[2]}</sup>}</span>
              ))}</span>
            </span>
          );
        })}
      </span>
    </div>
  );
}
