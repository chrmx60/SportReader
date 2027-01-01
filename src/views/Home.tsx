import { useState } from 'preact/hooks';
import { clubStyle } from '../lib/club';
import { day, time } from '../lib/format';
import type { Match } from '../lib/types';
import { matchesOf, outcome, standings } from '../lib/table';
import { teamUrl } from '../router';
import { leagueOf, shareUrl, teamOf, toggle, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Info, isLive, Live, Logo } from '../ui/parts';

function Card({ slug, editing }: { slug: string; editing: boolean }) {
  const s = useStore();
  const team = teamOf(s, slug);
  const league = leagueOf(s, slug);
  if (!team) return s.index ? null : <li class="club-card blank" aria-hidden="true" />;
  const list = league ? matchesOf(league, slug) : [];
  const next = list.find(isLive) ?? list.find((x) => x.status === 'scheduled');
  const shown = [list.findLast((x) => x.status === 'final'), next].filter((x): x is Match => !!x);
  const rank = league && standings(league).find((r) => r.slug === slug);
  const body = (
    <>
      <span class="club-id">
        <Logo team={team} size={60} />
        <span><strong class="club-name">{team.name}</strong><span class="club-sub">{rank?.played ? `Platz ${rank.rank}` : league?.name ?? ''}</span></span>
      </span>
      <span class="club-games">
        {shown.map((m) => {
          const other = league!.teams.find((t) => t.slug === (m.home === slug ? m.away : m.home));
          return (
            <span class="club-next" key={m.id}>
              {isLive(m) ? <Live /> : <span>{m.status === 'final' || m.tentative ? day(m.utc) : `${day(m.utc)}, ${time(m.utc)}`}</span>}
              <span class="club-other">{m.hs != null && <b>{m.status === 'final' ? `${outcome(m, slug)} ` : ''}{m.hs}:{m.as}</b>}{other?.short}<Logo team={other} size={28} /></span>
            </span>
          );
        })}
      </span>
    </>
  );
  return (
    <li class="club-slot">
      {editing ? (
        <div class="club-card" style={clubStyle(team)}>{body}
          <button type="button" class="remove" aria-label={`${team.name} entfernen`} onClick={() => toggle(slug)}><Icon name="minus" size={18} /></button>
        </div>
      ) : <a class="club-card" data-club={slug} style={clubStyle(team)} href={teamUrl(slug)}>{body}</a>}
    </li>
  );
}

export function Home() {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'SportReader', url: shareUrl() });
      else { await navigator.clipboard.writeText(shareUrl()); setCopied(true); }
    } catch { /* abgebrochen */ }
  };
  const on = editing && s.followed.length > 0;
  return (
    <main class="page home">
      <header class="home-head">
        <h1>Vereine</h1>
        {s.followed.length > 0 && <button type="button" class="text-button" onClick={() => setEditing(!editing)}>{on ? 'Fertig' : 'Bearbeiten'}</button>}
        <a class="icon-button" href="#/suche" aria-label="Suchen"><Icon name="search" size={22} /></a>
      </header>
      <ul class={`clubs${on ? ' editing' : ''}`}>{s.followed.map((x) => <Card key={x} slug={x} editing={on} />)}</ul>
      <a class="add-club" href="#/suche"><Icon name="plus" size={18} />Verein hinzufügen</a>
      <footer class="home-foot">
        {on && <button type="button" class="text-button" onClick={share}>{copied ? 'Link kopiert' : 'Auswahl teilen'}</button>}
        <Info title="Quellen">
          <p>Spieldaten von <a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB</a>, lizenziert unter ODbL 1.0, und <a href="https://www.thesportsdb.com" target="_blank" rel="noopener">TheSportsDB</a>.</p>
          <p>DEL-Statistiken von <a href="https://www.penny-del.org/statistik" target="_blank" rel="noopener">PENNY DEL</a>.</p>
          <p>Kader, Profile und Fakten aus <a href="https://de.wikipedia.org" target="_blank" rel="noopener">Wikipedia</a> (CC BY-SA 4.0) und <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0), Fotos von <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>.</p>
          <p>Logos gehören den jeweiligen Vereinen.</p>
        </Info>
      </footer>
    </main>
  );
}
