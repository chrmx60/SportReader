import { useState } from 'preact/hooks';
import type { Team } from '../lib/types';
import { back, teamUrl } from '../router';
import { toggle, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Logo } from '../ui/parts';
import './search.css';

function TeamRow({ team }: { team: Team }) {
  const on = useStore().followed.includes(team.slug);
  return (
    <li class="row">
      <a class="search-team" href={teamUrl(team.slug)}><Logo team={team} size={36} /><span class="name">{team.name}</span></a>
      <button type="button" class="icon-button" aria-pressed={on} aria-label={`${team.name} ${on ? 'entfernen' : 'hinzufügen'}`} onClick={() => toggle(team.slug)}><Icon name={on ? 'check' : 'plus'} size={20} /></button>
    </li>
  );
}

export function Search({ league: key }: { league?: string }) {
  const s = useStore();
  const [query, setQuery] = useState('');
  const leagues = s.index?.leagues ?? [];
  const league = leagues.find((l) => l.key === key);
  const q = query.trim().toLowerCase();
  const hits = leagues.flatMap((l) => l.teams).filter((t) => [t.name, t.short, t.nick].some((n) => n?.toLowerCase().includes(q)));
  return (
    <main class="page">
      <header class="page-head">
        <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
        <h1>{league?.name ?? 'Suche'}</h1>
      </header>
      {league ? <ul class="list">{league.teams.map((t) => <TeamRow key={t.slug} team={t} />)}</ul> : (
        <>
          <input class="search" type="search" placeholder="Verein" aria-label="Verein suchen" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
          {q ? (hits.length ? <ul class="list">{hits.map((t) => <TeamRow key={t.slug} team={t} />)}</ul> : <Empty title="Nichts gefunden" />)
            : <div class="list">{leagues.map((l) => <a key={l.key} class="row league-row" href={`#/suche/${l.key}`}>{l.name}<Icon name="chevron" size={14} /></a>)}</div>}
        </>
      )}
    </main>
  );
}
