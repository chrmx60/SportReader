import { facts, honours, section, sections } from '../lib/article';
import { article, clubsOf, entity, isItem, players, useLoad, type Player as Entry } from '../lib/lookup';
import { back, teamUrl } from '../router';
import { teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Logo } from '../ui/parts';
import { Credit, Facts as List, Links, Loading, Story } from './lookup/parts';
import { Player } from './Player';
import './search.css';

/** Steckbrief und Kader. Solange true, zeigt „Aktuell“ jedes Vereins die Zeile „Kader“. */
export const factsReady = true;

const GROUPS: [string, string][] = [['G', 'Tor'], ['D', 'Abwehr'], ['M', 'Mittelfeld'], ['F', 'Angriff'], ['', 'Spieler']];

export function Facts({ id }: { id: string }) {
  const s = useStore();
  const found = useLoad(id, async () => {
    const list = await players().catch(() => null);
    // id ist unser Kürzel, eine Wikidata-Nummer oder ein Artikel. Vereine der App haben dann immer ihren Kader.
    const own = Object.entries(list?.clubs ?? {});
    const slug = list?.clubs[id] || teamOf(s, id) ? id : own.find(([, c]) => !c.second && (c.item === id || c.article === id))?.[0];
    const club = slug ? list?.clubs[slug] : undefined;
    const e = club ? { name: club.article, article: club.article, person: false } : isItem(id) ? await entity(id) : slug ? null : await article(id).then((a) => a && { name: a.title.replace(/ \(.*\)$/, ''), article: a.title, person: false });
    const squad = slug ? list?.players.filter((p) => p.team === slug) ?? [] : [];
    if (!e && !squad.length) throw new Error('unbekannt');
    return { slug, second: club?.second, squad, ...e };
  });
  const d = found.data;
  const text = useLoad(d?.article && !d.person && !d.second ? d.article : null, () => article(d!.article!));
  const clubs = useLoad(d && !d.slug && !d.person && isItem(id) ? `v:${id}` : null, () => clubsOf(id));

  if (d?.person) return <Player id={id} />;
  const head = <header class="page-head"><button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button></header>;
  if (!d) return <main class="page">{head}{found.failed ? <Empty title="Nichts gefunden" /> : <Loading />}</main>;

  const team = d.slug ? teamOf(s, d.slug) : undefined;
  const name = team?.name ?? d.name ?? '';
  const titles = text.data ? honours(text.data.wiki) : [];
  const parts = text.data ? sections(text.data.text) : [];
  const history = section(parts, /^(Geschichte|Vereinsgeschichte|Historie)/);
  return (
    <main class="page">
      {head}
      <div class="person">{team && <Logo team={team} size={64} />}<h1>{name}</h1></div>
      {text.data && <List rows={facts(text.data.wiki)} />}
      <Squad players={d.squad} />
      {titles.length > 0 && <section><h2>Erfolge</h2><ul class="list">{titles.slice(0, 8).map((t) => <li key={t} class="row">{t}</li>)}</ul></section>}
      <Story title={history.length ? 'Geschichte' : 'Überblick'} parts={history.length ? history : parts.slice(0, 1)} name={name} />
      {!!clubs.data?.length && (
        <section>
          <h2>Vereine</h2>
          <ul class="list">{clubs.data.map((c) => <li key={c.c}><a class="row" href={`#/fakten/${c.c}`}><span class="name">{c.n}</span><Icon name="chevron" size={14} /></a></li>)}</ul>
        </section>
      )}
      <Links links={[...(team ? [['Spiele und Tabelle', teamUrl(team.slug)] as [string, string]] : []), ...(d.article ? [['Wikipedia', `https://de.wikipedia.org/wiki/${encodeURIComponent(d.article.replace(/ /g, '_'))}`] as [string, string]] : [])]} />
      <Credit text={!!text.data} />
    </main>
  );
}

function Squad({ players: all }: { players: Entry[] }) {
  return (
    <>
      {GROUPS.map(([key, label]) => {
        const group = all.filter((p) => (p.pos ?? '') === key);
        return group.length > 0 && (
          <section key={key}>
            <h2>{label}</h2>
            <ul class="list squad">{group.map((p) => (
              <li key={p.id}><a class="row" href={`#/spieler/${p.id}`}><span class="no">{p.no}</span><span class="name">{p.name}</span>{p.born && <small>{new Date().getFullYear() - Number(p.born.slice(0, 4)) - (new Date().toISOString().slice(5, 10) < p.born.slice(5, 10) ? 1 : 0)}</small>}</a></li>
            ))}</ul>
          </section>
        );
      })}
    </>
  );
}
