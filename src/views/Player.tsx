import { useMemo, useState } from 'preact/hooks';
import { honours, section, sections } from '../lib/article';
import { readBio, type Stint } from '../lib/bio';
import { article, factsUrl, isItem, mates, person, players, resolveId, seasonsOf, useLoad, type Mate, type Player as Entry } from '../lib/lookup';
import { nationName } from '../lib/nation';
import { merge, type Profile } from '../lib/wikidata';
import { back, teamUrl } from '../router';
import { leagueKeyOf, teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Logo, Sheet } from '../ui/parts';
import { Credit, Facts, Links, Loading, Story } from './lookup/parts';
import { Seasons } from './lookup/Seasons';
import './search.css';

const POS: Record<string, string> = { G: 'Tor', D: 'Abwehr', M: 'Mittelfeld', F: 'Angriff' };
const dateLong = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const age = (born: string, now = new Date()) => now.getFullYear() - Number(born.slice(0, 4)) - (now.toISOString().slice(5, 10) < born.slice(5, 10) ? 1 : 0);

export function Player({ id: raw }: { id: string }) {
  const s = useStore();
  const found = useLoad(raw, async () => {
    const id = await resolveId(raw);
    const [list, profile] = await Promise.all([players().catch(() => null), person(id).catch(() => null)]);
    const entry = list?.players.find((p) => p.id === id);
    if (!entry && !profile) throw new Error('unbekannt');
    return { id, entry, profile, article: profile?.article };
  });
  const d = found.data;
  const text = useLoad(d?.article, () => article(d!.article!));
  const old = useLoad(d && isItem(d.id) ? `m:${d.id}` : null, () => mates(d!.id));
  const seasons = useMemo(() => (text.data ? seasonsOf(text.data) : null), [text.data]);
  const live = useMemo(() => (text.data && d ? merge(d.profile ?? undefined, readBio(text.data.wiki)) : null), [text.data]);
  const [all, setAll] = useState<'mates' | 'honours' | null>(null);

  const head = <header class="page-head"><button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button></header>;
  if (!d) return <main class="page">{head}{found.failed ? <Empty title="Spieler nicht gefunden" /> : <Loading />}</main>;

  const { entry } = d;
  // Der Datenlauf ist höchstens eine Woche alt, der Artikel selbst ist immer neuer.
  const profile = live ?? d.profile;
  const team = entry && teamOf(s, entry.team);
  const hockey = s.index?.leagues.find((l) => l.key === (entry && leagueKeyOf(s, entry.team)))?.sport === 'hockey' || !!profile?.ids?.ep;
  const name = entry?.name ?? profile?.name ?? '';
  const born = entry?.born ?? profile?.born;
  const place = entry?.place?.split(',')[0] ?? profile?.place;
  const short = (n?: string) => n?.replace('Vereinigte Staaten', 'USA').replace('Vereinigtes Königreich', 'Großbritannien');
  const nations = [...new Set([...(profile?.nations ?? []), nationName(entry?.nation)].map(short).filter(Boolean))];
  const facts: [string, string | undefined][] = [
    ['Geboren', born && `${dateLong.format(new Date(born))} (${age(born)})`],
    ['Geburtsort', place],
    ['Nationalität', nations.join(', ')],
    ['Größe', profile?.height ? `${profile.height} cm` : undefined],
    ['Gewicht', profile?.weight ? `${profile.weight} kg` : undefined],
    [hockey ? 'Schusshand' : 'Fuß', profile?.foot],
    ['Draft', profile?.draft?.join('\n')],
    ['Im Verein seit', !profile?.career?.length ? entry?.since : undefined],
    ['Kam von', !profile?.career?.length ? entry?.from : undefined],
  ];
  const parts = text.data ? sections(text.data.text) : [];
  const story = section(parts, /^(Karriere|Spielerkarriere|Sportliche Karriere|Werdegang|Laufbahn|Leben|Vereinskarriere)/i);
  const titles = text.data ? honours(text.data.wiki) : [];
  return (
    <main class="page">
      {head}
      <div class="person">
        <Photo profile={profile} name={name} />
        <div>
          <h1>{name}</h1>
          {entry && <p>{[POS[entry.pos ?? ''], entry.no && `Nummer ${entry.no}`].filter(Boolean).join(', ')}</p>}
        </div>
      </div>
      {team && <a class="row person-team" href={teamUrl(team.slug)}><Logo team={team} size={28} /><span class="name">{team.name}</span><Icon name="chevron" size={14} /></a>}
      <Facts rows={facts} />
      <Career title="Stationen" stints={profile?.career} />
      <Career title="Nationalmannschaft" stints={profile?.national} />
      <Career title="Jugend" stints={profile?.youth} />
      {seasons && <Seasons table={seasons} />}
      {titles.length > 0 && (
        <section>
          <h2>Erfolge</h2>
          <ul class="list">{titles.slice(0, 4).map((t) => <li key={t} class="row">{t}</li>)}</ul>
          {titles.length > 4 && <button type="button" class="text-button" onClick={() => setAll('honours')}>Alle {titles.length}</button>}
        </section>
      )}
      <Story title="Werdegang" parts={story.length ? story : parts.slice(0, 1)} name={name} />
      {!!old.data?.length && (
        <section>
          <h2>Frühere Mitspieler</h2>
          <ul class="list">{old.data.slice(0, 5).map((m) => <MateRow key={m.player.id} mate={m} />)}</ul>
          {old.data.length > 5 && <button type="button" class="text-button" onClick={() => setAll('mates')}>Alle {old.data.length}</button>}
        </section>
      )}
      <Links links={outside(name, entry, profile, hockey)} />
      <Credit image={profile?.image} text={!!text.data} />
      {all && (
        <Sheet title={all === 'mates' ? 'Frühere Mitspieler' : 'Erfolge'} onClose={() => setAll(null)}>
          <ul class="list" onClick={(e) => (e.target as Element).closest('a') && setAll(null)}>
            {all === 'mates' ? old.data!.map((m) => <MateRow key={m.player.id} mate={m} />) : titles.map((t) => <li key={t} class="row">{t}</li>)}
          </ul>
        </Sheet>
      )}
    </main>
  );
}

function Photo({ profile, name }: { profile?: Profile | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (!profile?.image || broken) return null;
  return <img class="portrait" src={`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(profile.image)}?width=330`} alt={name} onError={() => setBroken(true)} />;
}

const span = ({ f, t }: Stint) => (f && t && f !== t ? `${f} bis ${t}` : f && !t ? `seit ${f}` : !f && t ? `bis ${t}` : f ? String(f) : '');
function Career({ title, stints }: { title: string; stints?: Stint[] }) {
  const [all, setAll] = useState(false);
  if (!stints?.length) return null;
  const few = !all && stints.length > 7;
  return (
    <section>
      <h2>{title}</h2>
      <ul class="list">
        {(few ? stints.slice(0, 5) : stints).map((x, i) => {
          const body = <><span class="what"><span class="name">{x.c}</span><small>{[span(x), x.l && 'Leihe'].filter(Boolean).join(', ')}</small></span>
            {!!x.g && <span class="state"><span>{x.g} {x.g === 1 ? 'Spiel' : 'Spiele'}</span>{!!x.s && <small>{x.s} {x.s === 1 ? 'Tor' : 'Tore'}</small>}</span>}</>;
          return <li key={i}>{x.a ? <a class="row" href={factsUrl(x.a)}>{body}</a> : <div class="row">{body}</div>}</li>;
        })}
      </ul>
      {few && <button type="button" class="text-button" onClick={() => setAll(true)}>Alle {stints.length}</button>}
    </section>
  );
}

function MateRow({ mate: m }: { mate: Mate }) {
  const s = useStore();
  return (
    <li><a class="row" href={`#/spieler/${m.player.id}`}>
      <Logo team={teamOf(s, m.player.team)} size={28} />
      <span class="what"><span class="name">{m.player.name}</span><small>{m.club}, {m.from} bis {m.to}</small></span>
      <Icon name="chevron" size={14} />
    </a></li>
  );
}

/** Transfermarkt und Eliteprospects erlauben keinen automatischen Abruf, deshalb nur Verweise. */
function outside(name: string, entry: Entry | undefined, profile: Profile | null, hockey: boolean): [string, string][] {
  const ids = profile?.ids ?? {};
  const q = encodeURIComponent(name);
  const out: [string, string][] = [];
  if (hockey) out.push(['Eliteprospects', ids.ep ? `https://www.eliteprospects.com/player.php?player=${ids.ep}` : `https://www.eliteprospects.com/search/player?q=${q}`]);
  else if (ids.tm || entry) out.push(['Transfermarkt', ids.tm ? `https://www.transfermarkt.de/-/profil/spieler/${ids.tm}` : `https://www.transfermarkt.de/schnellsuche/ergebnis/schnellsuche?query=${q}`]);
  if (ids.nhl) out.push(['NHL', `https://www.nhl.com/player/${ids.nhl}`]);
  if (profile?.article) out.push(['Wikipedia', `https://de.wikipedia.org/wiki/${encodeURIComponent(profile.article.replace(/ /g, '_'))}`]);
  return out;
}
