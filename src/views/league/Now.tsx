import type { ComponentChildren } from 'preact';
import { roundOf } from '../../lib/cup';
import { isDivided } from '../../lib/divisions';
import { day } from '../../lib/format';
import { glance } from '../../lib/rounds';
import { ifOver, isRegular, standings } from '../../lib/table';
import type { Match } from '../../lib/types';
import { gameUrl, leagueUrl, type Tab } from '../../router';
import { useStore } from '../../store';
import { Icon } from '../../ui/icons';
import { Pairing } from '../cup/Pairing';
import { NewsRow } from '../News';
import { Rows } from '../Table';
import '../sport/sport.css';
import type { LeagueProps } from './League';

/** Ein Spiel öffnet sich beim Favoriten, sonst beim Heimteam. */
export const useGameUrl = () => { const { followed } = useStore(); return (m: Match) => gameUrl(followed.includes(m.away) && !followed.includes(m.home) ? m.away : m.home, m.id); };

export function LeagueNow({ slug, league }: LeagueProps) {
  const s = useStore();
  const url = useGameUrl();
  const { live, next, last } = glance(league.matches, s.followed);
  const news = (s.news[slug]?.items ?? []).filter((i) => i.kind === 'article').slice(0, 3);
  const regular = league.matches.some((m) => isRegular(m) && m.status === 'final');
  const top = regular && !league.stages && !isDivided(league) ? standings(ifOver(league)).slice(0, 5) : [];
  const Part = ({ title, tab, children }: { title: string; tab: Tab; children: ComponentChildren }) => <section><h2><a href={leagueUrl(slug, tab)}>{title}<Icon name="chevron" size={16} /></a></h2>{children}</section>;
  /** Was alle Zeilen gemeinsam haben, steht einmal darüber. */
  const list = (matches: Match[], done = false) => {
    const rounds = new Set(matches.map(roundOf)), days = new Set(matches.map((m) => day(m.utc)));
    const oneDay = days.size === 1;
    const over = [rounds.size === 1 && roundOf(matches[0]), oneDay && day(matches[0].utc, true)].filter(Boolean).join(', ');
    return (
      <>
        {over && <p class="event-place">{over}</p>}
        <div class="list">{matches.map((m) => <Pairing key={m.id} match={m} cup={league} href={url(m)} dated={!oneDay} label={done && !oneDay ? day(m.utc) : undefined} />)}</div>
      </>
    );
  };
  return (
    <>
      {live.length > 0 && <Part title="Läuft gerade" tab="spiele">{list(live)}</Part>}
      {next.length > 0 && <Part title="Nächste Spiele" tab="spiele">{list(next)}</Part>}
      {last.length > 0 && <Part title="Letzte Ergebnisse" tab="spiele">{list(last, true)}</Part>}
      {top.length > 0 && <Part title="Tabelle" tab="tabelle"><Rows section={{ rows: top }} league={league} slug="" line={() => false} /></Part>}
      {news.length > 0 && <Part title="News" tab="news"><div class="list">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div></Part>}
    </>
  );
}
