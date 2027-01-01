import { useDeferredValue } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { players, searchWorld, useLoad } from '../lib/lookup';
import type { Team } from '../lib/types';
import { back, playerUrl, teamUrl } from '../router';
import { teamOf, toggle, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Logo } from '../ui/parts';
import './search.css';

/** Ligen ohne Spielplan in der App, zum Nachschlagen. Nummern aus Wikidata. */
const MORE: [string, [string, string][]][] = [
  ['Fußball', [['Q9448', 'Premier League'], ['Q324867', 'La Liga'], ['Q15804', 'Serie A'], ['Q13394', 'Ligue 1'], ['Q202699', 'Super League Schweiz'], ['Q609757', 'Frauen-Bundesliga'], ['Q150880', 'DFB-Pokal'], ['Q18756', 'Champions League'], ['Q18760', 'Europa League'], ['Q43310', 'Deutsche Nationalmannschaft']]],
  ['Eishockey', [['Q1215892', 'NHL'], ['Q14919807', 'DEL2'], ['Q315442', 'Oberliga'], ['Q301660', 'ICE Hockey League'], ['Q688866', 'National League'], ['Q392130', 'Svenska Hockeyligan'], ['Q456107', 'Liiga'], ['Q15388803', 'Champions Hockey League'], ['Q318305', 'Deutsche Nationalmannschaft']]],
  ['Weitere', [['Q540636', 'Basketball-Bundesliga'], ['Q155223', 'NBA'], ['Q185982', 'EuroLeague'], ['Q175762', 'Handball-Bundesliga'], ['Q1215884', 'NFL']]],
];

const fold = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Jedes Suchwort muss am Anfang eines Wortes stehen. */
const matcher = (q: string) => { const words = fold(q).split(' ').filter(Boolean); return (...names: (string | undefined)[]) => { const t = ` ${fold(names.filter(Boolean).join(' '))}`; return words.length > 0 && words.every((w) => t.includes(` ${w}`)); }; };

// Beim Zurückkehren aus einem Profil steht die Suche noch da.
let last = '';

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
  const [query, setQuery] = useState(last);
  const leagues = s.index?.leagues ?? [];
  const league = leagues.find((l) => l.key === key);
  const more = key === 'weitere';
  const q = useDeferredValue(query.trim());
  return (
    <main class="page">
      <header class="page-head">
        <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
        <h1>{league?.name ?? (more ? 'Weitere Ligen' : 'Suche')}</h1>
      </header>
      {league ? <ul class="list">{league.teams.map((t) => <TeamRow key={t.slug} team={t} />)}</ul>
        : more ? MORE.map(([sport, list]) => <section key={sport}><h2>{sport}</h2><div class="list">{list.map(([id, name]) => <Row key={id} href={`#/fakten/${id}`} name={name} />)}</div></section>)
        : (
          <>
            <input class="search" type="search" placeholder="Verein, Spieler oder Liga" aria-label="Verein, Spieler oder Liga suchen" autocomplete="off" autocorrect="off" spellcheck={false} value={query}
              onInput={(e) => { last = e.currentTarget.value; setQuery(last); }} />
            {q ? <Results q={q} />
              : <div class="list">{leagues.map((l) => <Row key={l.key} href={`#/suche/${l.key}`} name={l.name} />)}<Row href="#/suche/weitere" name="Weitere Ligen" /></div>}
          </>
        )}
    </main>
  );
}

const Row = ({ href, name, what }: { href: string; name: string; what?: string }) => (
  <a class="row" href={href}><span class="what"><span class="name">{name}</span>{what && <small>{what}</small>}</span><Icon name="chevron" size={14} /></a>
);

function Results({ q }: { q: string }) {
  const s = useStore();
  const hit = matcher(q);
  const leagues = s.index?.leagues ?? [];
  const teams = leagues.flatMap((l) => l.teams).filter((t) => hit(t.name, t.short, t.nick));
  const local = useLoad('players', players);
  const people = q.length < 2 ? [] : (local.data?.players ?? []).filter((p) => hit(p.name)).sort((a, b) => Number(s.followed.includes(b.team)) - Number(s.followed.includes(a.team)));
  const known = new Set([...people.map((p) => p.id), ...teams.map((t) => local.data?.clubs[t.slug]?.item)]);

  // Erst weltweit suchen, wenn kurz nichts mehr getippt wird.
  const [settled, settle] = useState('');
  useEffect(() => { const t = setTimeout(() => settle(q), 450); return () => clearTimeout(t); }, [q]);
  const world = useLoad(settled.length > 2 ? `w:${settled}` : null, () => searchWorld(settled));
  const rest = (settled === q ? world.data ?? [] : []).filter((h) => !known.has(h.id));
  const waiting = q.length > 2 && (settled !== q || world.data === undefined);

  return (
    <>
      {teams.length > 0 && <ul class="list">{teams.slice(0, 12).map((t) => <TeamRow key={t.slug} team={t} />)}</ul>}
      {people.length > 0 && (
        <section>
          <h2>Spieler</h2>
          <ul class="list">{people.slice(0, 8).map((p) => <li key={p.id}><a class="row" href={playerUrl(p.team, p.id)}><Logo team={teamOf(s, p.team)} size={36} /><span class="what"><span class="name">{p.name}</span><small>{teamOf(s, p.team)?.name}</small></span><Icon name="chevron" size={14} /></a></li>)}</ul>
        </section>
      )}
      {rest.length > 0 && <section><h2>Weltweit</h2><div class="list">{rest.map((h) => <Row key={h.id} href={`#/fakten/${h.id}`} name={h.name} what={h.what} />)}</div></section>}
      {!teams.length && !people.length && !rest.length && !waiting && <Empty title={world.failed ? 'Keine Verbindung' : 'Nichts gefunden'} />}
    </>
  );
}
