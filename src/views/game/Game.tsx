import { useEffect, useMemo, useState } from 'preact/hooks';
import { aboutMatch, gamePath, periods, type GameFile, type GameGoal } from '../../lib/game';
import { saveToCalendar } from '../../lib/calendar';
import { place } from '../../lib/divisions';
import { ago } from '../../lib/format';
import { counts, matchesOf, outcome } from '../../lib/table';
import type { League, Match } from '../../lib/types';
import { loadNews, useStore } from '../../store';
import { Duel, Empty, Logo, MatchRow, Result } from '../../ui/parts';
import { NewsRow } from '../News';
import { Course } from './Course';
import { Players } from './Players';
import { Versus } from './Versus';
import './game.css';

const BASE: string = import.meta.env.VITE_DATA_URL || './data';
/* Ausführliche Werte gibt es bisher nur für die DEL. */
const RICH = new Set(['del']);

/** Schon Geladenes steht beim Zurückkommen sofort da, sonst stimmt die Scrollposition nicht. */
const seen = new Map<string, GameFile>();

/** undefined: lädt noch, null: gibt es nicht */
function useGame(league: League, m?: Match): GameFile | null | undefined {
  const path = m?.status === 'final' && RICH.has(league.key) ? gamePath(league, m) : null;
  const [got, setGot] = useState<{ path: string; file: GameFile | null } | null>(null);
  useEffect(() => {
    if (!path || seen.has(path)) return;
    let on = true;
    fetch(`${BASE}/${path}.json?t=${Math.floor(Date.now() / 6e5)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((file: GameFile | null) => {
      if (file) seen.set(path, file);
      if (on) setGot({ path, file });
    });
    return () => { on = false; };
  }, [path]);
  return !path ? null : seen.get(path) ?? (got?.path === path ? got.file : undefined);
}

export function Game({ slug, league, id }: { slug: string; league: League; id: string }) {
  const s = useStore();
  const m = league.matches.find((x) => x.id === id);
  const game = useGame(league, m);
  useEffect(() => { if (m) loadNews([m.home, m.away]); }, [m?.home, m?.away]);
  const [home, away] = [m && s.news[m.home]?.items, m && s.news[m.away]?.items];
  const news = useMemo(() => (m ? aboutMatch(league, m, { home, away }) : []), [league, m, home, away]);
  if (!m) return <Empty title="Spiel nicht gefunden" />;
  const articles = news.filter((i) => i.kind === 'article'), videos = news.filter((i) => i.kind === 'video');
  const met = league.matches.filter((x) => x.id !== m.id && x.status === 'final' && [x.home, x.away].includes(m.home) && [x.home, x.away].includes(m.away));
  const facts = [m.roundName, m.venue ?? game?.venue, game?.crowd && `${game.crowd.toLocaleString('de-DE')} Zuschauer`].filter(Boolean).join(', ');
  return (
    <div class="game">
      <div class="duel-box">
        <Duel match={m} league={league} />
        {game && <p class="periods">{periods(game.goals).map(([a, b]) => `${a}:${b}`).join(', ')}</p>}
        {!game && m.periods && <p class="periods">{m.periods.map(([a, b]) => `${a}:${b}`).join(', ')}</p>}
        <p>{facts}</p>
      </div>
      {game ? <RichGoals goals={game.goals} /> : game === null && m.goals.length > 0 && <Goals m={m} />}
      {game && <Course game={game} match={m} league={league} own={slug} />}
      {game && <Versus game={game} own={slug === m.home ? 'home' : 'away'} />}
      {game && <Players game={game} match={m} league={league} own={slug} />}
      {m.status === 'scheduled' && <Form league={league} match={m} />}
      {m.status === 'scheduled' && !m.tentative && <button type="button" class="big-button" onClick={() => saveToCalendar(m, league)}>In Kalender sichern</button>}
      {videos.length > 0 && (
        <section><h2>Videos</h2><div class="clips">{videos.map((i) => (
          <a key={i.url} href={i.url} target="_blank" rel="noopener noreferrer">
            <img src={`https://i.ytimg.com/vi/${i.video}/mqdefault.jpg`} alt="" loading="lazy" width="320" height="180" />
            <span><span class="headline">{i.title}</span><small>{ago(i.date)}</small></span>
          </a>
        ))}</div></section>
      )}
      {articles.length > 0 && <Articles items={articles} />}
      {met.length > 0 && <section><h2>Diese Saison</h2><div class="list">{met.map((x) => <MatchRow key={x.id} match={x} league={league} own={slug} />)}</div></section>}
      {game && <p class="note source">Spieldaten: <a href="https://www.penny-del.org/statistik" target="_blank" rel="noopener">PENNY DEL</a></p>}
    </div>
  );
}

const KIND = { EN: 'leeres Tor', PS: 'Penalty', PP: 'Überzahl', SH: 'Unterzahl' };
function RichGoals({ goals }: { goals: GameGoal[] }) {
  if (!goals.length) return null;
  const at = [0, 0];
  return (
    <section><h2>Tore</h2><ol class="goals-list rich">{goals.map((g, i) => {
      at[g.side === 'home' ? 0 : 1]++;
      return (
        <li key={i} class={g.side}>
          <span class="minute">{Math.ceil(g.time / 60)}′</span>
          <span class="who">{g.by?.name ?? 'Unbekannt'}{g.kind && <small> {KIND[g.kind]}</small>}{g.assists.length > 0 && <small class="assists">{g.assists.join(', ')}</small>}</span>
          <span class="score">{at[0]}:{at[1]}</span>
        </li>
      );
    })}</ol></section>
  );
}
const Goals = ({ m }: { m: Match }) => (
  <section><h2>Tore</h2><ol class="goals-list">{m.goals.map((g, i) => (
    <li key={i} class={g.side ?? ''}>
      <span class="minute">{g.minute ? `${g.minute}′` : ''}</span>
      <span class="who">{g.name ?? 'Unbekannt'}{g.note && <small> {g.note}</small>}</span>
      <span class="score">{g.hs}:{g.as}</span>
    </li>
  ))}</ol></section>
);

/** Vor dem Spiel: wo beide stehen und wie es zuletzt lief. */
function Form({ league, match: m }: { league: League; match: Match }) {
  const rows = [m.home, m.away].map((slug) => ({ slug, team: league.teams.find((t) => t.slug === slug), row: place(league, slug), last: matchesOf(league, slug).filter(counts).slice(-5) }));
  if (rows.some((r) => !r.last.length)) return null;
  return (
    <section><h2>Form</h2><div class="list">{rows.map(({ slug, team, row, last }) => (
      <div key={slug} class="row">
        <Logo team={team} size={36} />
        <span class="what"><span class="name">{team?.short}</span><small>Platz {row?.rank}, {league.sport === 'basketball' || league.sport === 'american' ? `${row?.won} ${row?.won === 1 ? 'Sieg' : 'Siege'}` : `${row?.points} Punkte`}</small></span>
        <span class="last">{last.map((x) => <Result key={x.id} o={outcome(x, slug)} />)}</span>
      </div>
    ))}</div></section>
  );
}

function Articles({ items }: { items: Parameters<typeof NewsRow>[0]['item'][] }) {
  const [all, setAll] = useState(items.length <= 5);
  return (
    <section><h2>Artikel</h2>
      <div class="list">{(all ? items : items.slice(0, 4)).map((i) => <NewsRow key={i.url} item={i} />)}</div>
      {!all && <button type="button" class="text-button" onClick={() => setAll(true)}>Alle {items.length} Artikel</button>}
    </section>
  );
}
