import { useEffect, useMemo, useState } from 'preact/hooks';
import { honours, section, sections } from '../lib/article';
import { readBio, type Stint } from '../lib/bio';
import { article, factsUrl, isItem, mates, person, players, resolveId, sameName, seasonsOf, statIds, useLoad, type Mate, type Player as Entry } from '../lib/lookup';
import { nationName } from '../lib/nation';
import { merge, type Profile } from '../lib/wikidata';
import type { Entity } from '../lib/metrics';
import type { League } from '../lib/types';
import { back, playerUrl, replace } from '../router';
import { leagueKeyOf, teamOf, useStore } from '../store';
import { Icon } from '../ui/icons';
import { Empty, Logo, Segments, Sheet } from '../ui/parts';
import { Credit, Facts, Links, Loading, Story } from './lookup/parts';
import { Seasons } from './lookup/Seasons';
import { PlayerNumbers, useNumbers } from './stats/PlayerNumbers';
import './search/search.css';

const POS: Record<string, string> = { G: 'Tor', D: 'Abwehr', M: 'Mittelfeld', F: 'Angriff', Guard: 'Guard', Forward: 'Forward', Center: 'Center' };
type Part = 'numbers' | 'profile';
const dateLong = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const age = (born: string, now = new Date()) => now.getFullYear() - Number(born.slice(0, 4)) - (now.toISOString().slice(5, 10) < born.slice(5, 10) ? 1 : 0);

/** Nummer in der Statistik („verein/Name“ bei Torschützen) oder bei Wikidata. */
function useProfile(raw: string) {
  return useLoad(raw, async () => {
    const list = await players().catch(() => null);
    const [team, scorer] = raw.includes('/') ? raw.split('/') : [];
    const id = scorer ? sameName(scorer, list?.players.filter((p) => p.team === team) ?? [])?.id : await resolveId(raw);
    const profile = id ? await person(id).catch(() => null) : null;
    const entry = list?.players.find((p) => p.id === id);
    const squad = entry && list!.players.filter((p) => p.team === entry.team);
    const ids = new Set([raw, ...(id ? await statIds(id) : [])]);
    if (!entry && !profile) return { id: id ?? raw, ids };
    return { id: id!, ids, entry, squad, profile, article: profile?.article };
  });
}

/** Spieler ohne Verein in der App. Alle anderen öffnen in ihrem Verein. */
export function Player({ id }: { id: string }) {
  const s = useStore();
  const found = useProfile(id);
  const d = found.data;
  const [photo, setPhoto] = useState(false);
  const home = d?.entry && teamOf(s, d.entry.team)?.slug;
  useEffect(() => { if (home) replace(playerUrl(home, id)); }, [home]);
  return (
    <main class="page">
      <header class="page-head"><button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button></header>
      {found.failed || (d && !d.entry && !d.profile) ? <Empty title="Spieler nicht gefunden" /> : d && !home ? <><Head d={d} onPhoto={setPhoto} /><About d={d} photo={photo} /></> : <Loading />}
    </main>
  );
}

/** Spieler im Verein: oben wer er ist, darunter Zahlen oder Steckbrief. */
interface PageProps { /** aus dem Kader kommt man zum Steckbrief, sonst zu den Zahlen */ start: Part; id: string; year?: string; slug: string }
export function PlayerPage({ league, ...p }: PageProps & { league?: League }) {
  return league ? <Page {...p} league={league} /> : <Loading />;
}
function Page({ id, slug, league, year, start }: PageProps & { league: League }) {
  const found = useProfile(id);
  const d = found.data;
  const match = useMemo(() => d && ((e: Entity) => d.ids.has(e.id) || (!!d.entry && e.id.includes('/') && e.team === d.entry.team && sameName(e.name, d.squad!)?.id === d.id)), [d]);
  const numbers = useNumbers(league, match ?? undefined, year);
  const [photo, setPhoto] = useState(false);
  const [chosen, setChosen] = useState<Part>(start);
  if (found.failed) return <Empty title="Spieler nicht gefunden" />;
  if (!d || numbers === undefined) return <Loading />;
  const known = !!d.entry || !!d.profile;
  if (!known && !numbers) return <Empty title="Spieler nicht gefunden" />;
  const part = !numbers ? 'profile' : !known ? 'numbers' : chosen;
  return (
    <>
      <Head d={d} name={numbers?.entity.name} info={numbers?.info} onPhoto={setPhoto} />
      {numbers && known && <Segments label="Ansicht" value={part} onChange={setChosen} options={[{ value: 'numbers', label: 'Statistik' }, { value: 'profile', label: 'Steckbrief' }]} />}
      {part === 'numbers' ? <PlayerNumbers of={numbers!} slug={slug} league={league} year={year} /> : <div class="about"><About d={d} photo={photo} /></div>}
    </>
  );
}

export type Found = NonNullable<ReturnType<typeof useProfile>['data']>;
function Head({ d, name, info, onPhoto }: { onPhoto: (there: boolean) => void; d: Found; name?: string; info?: { pos: string; no: number | null; born: string } }) {
  const pos = d.entry?.pos ?? info?.pos, no = d.entry?.no ?? info?.no, born = d.entry?.born ?? d.profile?.born ?? info?.born;
  const title = d.entry?.name ?? d.profile?.name ?? name ?? '';
  return (
    <div class="person">
      <Photo profile={d.profile} name={title} onPhoto={onPhoto} />
      <div>
        <h1>{title}</h1>
        <p>{[pos && POS[pos], no && `Nummer\u00a0${no}`, born && `${age(born)}\u00a0Jahre`].filter(Boolean).join(', ')}</p>
      </div>
    </div>
  );
}

export function About({ d, photo, solo }: { d: Found; photo: boolean; /** Einzelsportler: keine Mitspieler */ solo?: boolean }) {
  const s = useStore();
  const text = useLoad(d?.article, () => article(d!.article!));
  const old = useLoad(d && !solo && isItem(d.id) ? `m:${d.id}` : null, () => mates(d!.id));
  const seasons = useMemo(() => (text.data ? seasonsOf(text.data) : null), [text.data]);
  const live = useMemo(() => (text.data && d ? merge(d.profile ?? undefined, readBio(text.data.wiki)) : null), [text.data]);
  const [all, setAll] = useState<'mates' | 'honours' | null>(null);

  const { entry } = d;
  // Der Datenlauf ist höchstens eine Woche alt, der Artikel selbst ist immer neuer.
  const profile = live ?? d.profile ?? null;
  const hockey = s.index?.leagues.find((l) => l.key === (entry && leagueKeyOf(s, entry.team)))?.sport === 'hockey' || !!profile?.ids?.ep;
  const name = entry?.name ?? profile?.name ?? '';
  const born = entry?.born ?? profile?.born;
  const place = entry?.place?.split(',')[0] ?? profile?.place;
  const short = (n?: string) => n?.replace('Vereinigte Staaten', 'USA').replace('Vereinigtes Königreich', 'Großbritannien').replace('Königreich der Niederlande', 'Niederlande').replace('Königreich Dänemark', 'Dänemark');
  const nations = [...new Set([...(profile?.nations ?? []), nationName(entry?.nation)].map(short).filter(Boolean))];
  const facts: [string, string | undefined][] = [
    ['Geboren', born && dateLong.format(new Date(born))],
    ['Geburtsort', place],
    ['Nationalität', nations.join(', ')],
    ['Größe', profile?.height ? `${profile.height} cm` : undefined],
    ['Gewicht', profile?.weight ? `${profile.weight} kg` : undefined],
    [hockey ? 'Schusshand' : 'Fuß', profile?.foot],
    ['Draft', profile?.draft?.join('\n')],
    ['Im Verein seit', !profile?.career?.length ? entry?.since : undefined],
    ['Kam von', !profile?.career?.length ? entry?.from : undefined],
    ['Vertrag bis', profile?.until ? String(profile.until) : undefined],
  ];
  const parts = text.data ? sections(text.data.text) : [];
  const story = section(parts, /^(Karriere|Spielerkarriere|Sportliche Karriere|Werdegang|Laufbahn|Leben|Vereinskarriere)/i);
  const titles = text.data ? honours(text.data.wiki) : [];
  return (
    <>
      <Facts rows={facts} />
      {/* Bei Einzelsportlern fehlt Wikidata oft das heutige Team (Verstappen ohne Red Bull), dann lieber keine Liste. */}
      {(!solo || profile?.career?.some((x) => x.f && !x.t)) && <Career title="Stationen" stints={profile?.career} />}
      <Career title="Nationalmannschaft" stints={profile?.national} />
      <Career title="Jugend" stints={profile?.youth} />
      {seasons && <Seasons table={seasons} />}
      {!seasons && profile?.club && <Seasons title={`Einsätze für ${profile.club.name}`} table={profile.club.table} />}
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
      <Credit image={photo ? profile?.image : undefined} text={!!text.data} />
      {all && (
        <Sheet title={all === 'mates' ? 'Frühere Mitspieler' : 'Erfolge'} onClose={() => setAll(null)}>
          <ul class="list" onClick={(e) => (e.target as Element).closest('a') && setAll(null)}>
            {all === 'mates' ? old.data!.map((m) => <MateRow key={m.player.id} mate={m} />) : titles.map((t) => <li key={t} class="row">{t}</li>)}
          </ul>
        </Sheet>
      )}
    </>
  );
}

/** Commons bremst bei vielen Aufrufen, deshalb ein zweiter Versuch. */
export function Photo({ profile, name, onPhoto }: { profile?: Pick<Profile, 'image'> | null; name: string; onPhoto: (there: boolean) => void }) {
  const [tries, setTries] = useState(0);
  if (!profile?.image || tries > 1) return null;
  return <img key={tries} class="portrait" src={`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(profile.image)}?width=330`} alt={name}
    onLoad={() => onPhoto(true)} onError={() => { if (tries) setTries(2); else setTimeout(() => setTries(1), 2500); }} />;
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
    <li><a class="row" href={playerUrl(m.player.team, m.player.id)}>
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
  if (profile?.source && !profile.article) out.push(['Wikipedia', `https://en.wikipedia.org/wiki/${encodeURIComponent(profile.source.replace(/ /g, '_'))}`]);
  if (profile?.article) out.push(['Wikipedia', `https://de.wikipedia.org/wiki/${encodeURIComponent(profile.article.replace(/ /g, '_'))}`]);
  return out;
}
