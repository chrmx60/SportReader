import { useState } from 'preact/hooks';
import { currentStage, groupsOf, isOpen, knockout, stagesOf, type Play, type Tie } from '../../lib/cup';
import { signed } from '../../lib/format';
import { ifOver, playing } from '../../lib/table';
import type { CupStage, Match } from '../../lib/types';
import { Empty, Logo, Playing, Segments } from '../../ui/parts';
import { Tree, type TreeSide } from '../../ui/Tree';
import './cup.css';

interface Props {
  play: Play;
  own?: string;
  /** Wohin ein Duell führt */
  href?: (m: Match) => string;
  /** Wohin ein Team führt */
  teamHref?: (slug: string) => string | undefined;
}

const chosen = new Map<string, number>();
/** Gruppen und Turnierbaum eines Wettbewerbs. Beginnt mit dem Abschnitt, der gerade läuft. */
export function Stages({ play, own, href, teamHref, id }: Props & { id: string }) {
  const stages = stagesOf(play);
  const [at, setAt] = useState(chosen.get(id) ?? currentStage(play));
  const stage = stages[at] ?? stages[0];
  if (!stage) return <Empty title="Noch keine Auslosung" />;
  return (
    <>
      {stages.length > 1 && <Segments label="Abschnitt" value={stage.name} onChange={(n) => { const i = stages.findIndex((s) => s.name === n); chosen.set(id, i); setAt(i); }} options={stages.map((s) => ({ value: s.name, label: s.name }))} />}
      <div class={stages.length > 1 ? 'below-segments' : ''}>
        {stage.knockout ? <Knockout play={play} stage={stage} own={own} href={href} /> : groupsOf(ifOver(play), stage).map((g) => <Group key={g.name} group={g} play={play} own={own} href={href} teamHref={teamHref} />)}
      </div>
    </>
  );
}

export function Group({ group: g, play, own, href, teamHref }: { group: ReturnType<typeof groupsOf>[number] } & Pick<Props, 'play' | 'own' | 'href' | 'teamHref'>) {
  const now = playing(play.matches);
  return (
    <table class="standings group">
      <thead><tr><th scope="col" colSpan={2} class="group-name">{g.name}</th><th scope="col"><abbr title="Spiele">Sp</abbr></th><th scope="col"><abbr title="Tordifferenz">Diff</abbr></th><th scope="col"><abbr title="Punkte">Pkt</abbr></th></tr></thead>
      <tbody>{g.rows.map((r) => {
        const team = play.teams.find((t) => t.slug === r.slug);
        const body = <><Logo team={team} size={28} /><span class={`name${team?.open ? ' open' : ''}`}>{team?.short}</span></>;
        const url = teamHref?.(r.slug), m = now.get(r.slug);
        return (
          <tr key={r.slug} class={`${r.slug === own ? 'own' : ''}${r.rank === g.advance && r.rank < g.rows.length ? ' zone' : ''}`}>
            <td class="rank">{r.rank}</td>
            <th scope="row"><span class="club-cell">{url ? <a class="club" href={url}>{body}</a> : <span class="club">{body}</span>}<Playing match={m} own={r.slug} teams={play.teams} href={m && href?.(m)} /></span></th>
            <td>{r.played}</td><td>{signed(r.diff)}</td><td class="points">{r.points}</td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}

/** Der Baum beginnt spätestens mit dem Achtelfinale, frühere Runden stehen bei den Spielen. */
export function Knockout({ play, stage, own, href, max = 8 }: { play: Play; stage?: CupStage; max?: number } & Pick<Props, 'own' | 'href'>) {
  const all = knockout(play, stage).rounds;
  const late = all.filter((r) => r.ties.length <= max).slice(-4);
  if (!late.length) return <Empty title="Der Turnierbaum beginnt mit dem Achtelfinale" />;
  const team = (s: string) => play.teams.find((t) => t.slug === s);
  const side = (t: Tie, s: string, k: 0 | 1): TreeSide => ({
    id: s, team: team(s), value: t.score ? String(t.score[k]) : '', own: s === own && !!own,
    // Solange nichts entschieden ist, sind beide gleich wichtig.
    on: t.winner ? t.winner === s : true, label: [team(s)?.name ?? 'Offen', t.score?.[k]].filter((x) => x != null).join(' '),
  });
  const target = (t: Tie) => (isOpen(play.teams, t.a) && isOpen(play.teams, t.b) ? undefined : t.matches.find((m) => m.status !== 'final') ?? t.matches.at(-1));
  return (
    <Tree names={play.sport === 'darts'} rounds={late.map((r, i) => ({
      name: r.name,
      cells: r.ties.map((t, k) => {
        const next = i + 1 < late.length ? t.next : -1;
        const goal = next >= 0 ? late[i + 1].ties[next] : undefined;
        const m = target(t);
        const lower = goal && ([t.winner, t.a, t.b].includes(goal.b) && !isOpen(play.teams, goal.b) ? 1 : [t.a, t.b].includes(goal.a) && !isOpen(play.teams, goal.a) ? 0 : k % 2);
        return { key: t.key, next, into: lower ? 1 as const : 0 as const, href: m && href?.(m), sides: [side(t, t.a, 0), side(t, t.b, 1)] as [TreeSide, TreeSide] };
      }),
    }))} />
  );
}
