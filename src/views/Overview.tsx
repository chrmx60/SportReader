import { useState } from 'preact/hooks';
import type { League, Match, Team } from '../lib/types';
import { matchesOf, standings } from '../lib/table';
import { signed } from '../lib/format';
import { activate, leagueOf, teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { isLive, Mark, Scoreboard } from '../ui/parts';
import { MatchSheet } from '../ui/MatchSheet';
import { collect, NewsRow } from './News';

function TeamBlock({ team, league, onOpen }: { team: Team; league: League; onOpen: (m: Match) => void }) {
  const list = matchesOf(league, team.slug);
  const live = list.find(isLive);
  const last = list.findLast((m) => m.status === 'final');
  const next = list.find((m) => m.status === 'scheduled');
  const table = standings(league);
  const at = table.findIndex((r) => r.slug === team.slug);
  const from = Math.max(0, Math.min(at - 1, table.length - 3));
  const name = (slug: string) => league.teams.find((t) => t.slug === slug)!;
  const go = (tab: string) => () => { activate(team.slug); location.hash = tab; };
  const board = (m: Match, label: string) => (
    <button type="button" class="row board" onClick={() => onOpen(m)}><Scoreboard match={m} league={league} label={label} /></button>
  );
  return (
    <section class="team-block">
      <header><h2>{team.name}</h2><p>{league.name}</p></header>
      <div class="group">
        {live && board(live, 'Jetzt')}
        {!live && next && board(next, 'Nächstes Spiel')}
        {last && board(last, 'Letztes Spiel')}
        {!next && !live && !last && <p class="row note">Noch keine Spiele in dieser Saison.</p>}
      </div>
      <button type="button" class="group mini-table" onClick={go('tabelle')} aria-label={`Tabelle ${league.name} öffnen`}>
        {table.slice(from, from + 3).map((r) => (
          <span key={r.slug} class={`row${r.slug === team.slug ? ' own' : ''}`}>
            <span class="rank">{r.rank}</span>
            <Mark team={name(r.slug)} />
            <span class="name">{name(r.slug).short}</span>
            <span class="num diff">{signed(r.diff)}</span>
            <span class="num points">{r.points}</span>
          </span>
        ))}
      </button>
    </section>
  );
}

export function Overview() {
  const s = useStore();
  const [open, setOpen] = useState<{ m: Match; l: League } | null>(null);
  const news = collect(s, 'alle').filter((i) => i.kind === 'article').slice(0, 5);
  return (
    <>
      <div class="blocks">
        {s.followed.map((slug) => {
          const team = teamOf(s, slug);
          const league = leagueOf(s, slug);
          return team && league ? <TeamBlock key={slug} team={team} league={league} onOpen={(m) => setOpen({ m, l: league })} /> : null;
        })}
      </div>
      {news.length > 0 && (
        <section class="team-block">
          <header class="with-link"><h2>News</h2><a href="#news">Alle<Icon name="chevron" size={12} /></a></header>
          <div class="group">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div>
        </section>
      )}
      {open && <MatchSheet match={open.m} league={open.l} onClose={() => setOpen(null)} />}
    </>
  );
}
