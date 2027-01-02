import { useState } from 'preact/hooks';
import { coming, currentStage, groupsOf, isOpen, knockout, ownTeam, results, roundOf, stagesOf } from '../../lib/cup';
import { day, span } from '../../lib/format';
import { calendarUrl } from '../../lib/subscribe';
import { ifOver } from '../../lib/table';
import type { Cup, Match } from '../../lib/types';
import { eventUrl, sportUrl, teamUrl } from '../../router';
import { teamOf, useStore } from '../../store';
import { Chances } from '../../ui/Chances';
import { Icon } from '../../ui/icons';
import { Duel, Empty, Info, isLive, Menu, Segments } from '../../ui/parts';
import { NewsRow } from '../News';
import type { SportProps } from '../sport/Sport';
import { extraTime, Pairing } from './Pairing';
import { Group, Knockout, Stages } from './Stages';

const Dates = ({ cup }: { cup: Cup }) => (cup.start ? <p class="event-place">{[span(`${cup.start}T12:00:00Z`, `${cup.end}T12:00:00Z`), cup.place].filter(Boolean).join(', ')}</p> : null);
const byDay = (list: Match[]) => { const out = new Map<string, Match[]>(); for (const m of list) out.set(day(m.utc, true), [...(out.get(day(m.utc, true)) ?? []), m]); return [...out]; };

/** Spiele eines Tages. Die Runde steht im Kopf, wenn alle dieselbe spielen, sonst an jeder Zeile. */
function Day({ name, list, cup, slug, action }: { name: string; list: Match[]; cup: Cup; slug: string; action?: preact.ComponentChildren }) {
  const rounds = new Set(list.map(roundOf));
  const one = rounds.size === 1 && list.length > 0;
  return (
    <section>
      <div class="day-head"><h3>{one ? `${name}, ${roundOf(list[0])}` : name}</h3>{action}</div>
      <div class="list">{list.map((m) => <Pairing key={m.id} match={m} cup={cup} slug={slug} label={one ? undefined : roundOf(m)} />)}</div>
    </section>
  );
}

export function CupNow({ slug, series }: SportProps) {
  const s = useStore();
  const cup = series.cup!;
  const own = ownTeam(cup, s.followed);
  const next = coming(cup), done = results(cup);
  const mine = next.find((m) => m.home === own || m.away === own);
  const [today] = byDay(next.filter((m) => m !== mine));
  const last = byDay([...done].reverse())[0];
  const stages = stagesOf(cup), stage = stages[currentStage(cup)];
  const groups = stage && !stage.knockout ? groupsOf(ifOver(cup), stage) : [];
  const shown = groups.filter((g) => g.rows.some((r) => r.slug === (own ?? cup.own)));
  const news = (s.news[slug]?.items ?? []).filter((i) => i.kind === 'article').slice(0, 3);
  const more = (title: string, tab: 'kalender' | 'wertung' | 'news') => <h2><a href={sportUrl(slug, tab)}>{title}<Icon name="chevron" size={16} /></a></h2>;
  return (
    <>
      {!cup.matches.length && <section><Dates cup={cup} /></section>}
      {mine && <section><h2>{isLive(mine) ? 'Läuft gerade' : 'Nächstes Spiel'}</h2><a class="duel-button" href={eventUrl(slug, mine.id)}><Duel match={mine} league={cup} /></a></section>}
      {today && <Block title={today[1].some(isLive) ? 'Läuft gerade' : today[0]} list={today[1]} />}
      {last && <Block title={next.length ? 'Letzte Ergebnisse' : 'Ergebnisse'} list={last[1]} dated={last[0]} />}
      {stage && (stage.knockout ? knockout(cup, stage).rounds.filter((r) => r.ties.length <= 4).length > 1 : shown.length > 0) && (
        <section>
          {more('Turnier', 'wertung')}
          {stage.knockout ? <Knockout play={cup} stage={stage} own={own} max={4} href={(m) => eventUrl(slug, m.id)} /> : shown.map((g) => <Group key={g.name} group={g} play={cup} own={own ?? cup.own} href={(m) => eventUrl(slug, m.id)} />)}
        </section>
      )}
      {news.length > 0 && <section>{more('News', 'news')}<div class="list">{news.map((i) => <NewsRow key={i.url} item={i} />)}</div></section>}
    </>
  );

  function Block({ title, list, dated }: { title: string; list: Match[]; dated?: string }) {
    const rounds = new Set(list.map(roundOf));
    const part = list.slice(0, 4);
    return (
      <section>
        {more(title, 'kalender')}
        {(dated || rounds.size === 1) && <p class="event-place">{[dated, rounds.size === 1 && roundOf(list[0])].filter(Boolean).join(', ')}</p>}
        <div class="list">{part.map((m) => <Pairing key={m.id} match={m} cup={cup} slug={slug} label={rounds.size > 1 ? roundOf(m) : undefined} />)}</div>
      </section>
    );
  }
}

const chosen = new Map<string, { which: 'next' | 'done'; team: string }>();
const PAGE = 48;
export function CupMatches({ slug, info, series }: SportProps) {
  const cup = series.cup!;
  const next = coming(cup), done = [...results(cup)].reverse();
  const [view, setView] = useState(chosen.get(slug) ?? { which: next.length ? 'next' as const : 'done' as const, team: '' });
  const [count, setCount] = useState(PAGE);
  const pick = (v: Partial<typeof view>) => { const to = { ...view, ...v }; chosen.set(slug, to); setView(to); setCount(PAGE); };
  if (!cup.matches.length) return <Empty title="Noch kein Spielplan" />;
  const teams = cup.teams.filter((t) => !t.open).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const list = (view.which === 'next' ? next : done).filter((m) => !view.team || m.home === view.team || m.away === view.team);
  const days = byDay(list.slice(0, count));
  const title = cup.teams.find((t) => t.slug === cup.own);
  return (
    <>
      <Segments label="Spiele" value={view.which} onChange={(which) => pick({ which })} options={[{ value: 'next', label: 'Kommend' }, { value: 'done', label: 'Ergebnisse' }]} />
      <div class="toolbar below-segments">
        <Menu label="Team" value={view.team} onChange={(team) => pick({ team })} options={[{ value: '', label: cup.sport === 'darts' ? 'Alle Spieler' : 'Alle Teams' }, ...teams.map((t) => ({ value: t.slug, label: t.name }))]} />
        {view.which === 'next' && next.length > 0 && <span class="tree-tools"><a class="text-button" href={calendarUrl(slug)}>Abonnieren</a>
          <Info title="Kalender-Abo"><p>{title ? `Im Abo stehen alle Spiele von ${title.name} und alle ab dem Achtelfinale.` : `Im Abo stehen die Spiele ab dem Achtelfinale (${info.short}).`}</p></Info></span>}
      </div>
      {!list.length && <Empty title={view.which === 'next' ? 'Keine weiteren Spiele' : 'Noch keine Ergebnisse'} />}
      {days.map(([name, l]) => <Day key={name} name={name} list={l} cup={cup} slug={slug} />)}
      {list.length > count && <button type="button" class="big-button" onClick={() => setCount(count + PAGE)}>Mehr</button>}
    </>
  );
}

export function CupStages({ slug, series }: SportProps) {
  const s = useStore();
  const cup = series.cup!;
  const own = ownTeam(cup, s.followed) ?? cup.own;
  const teamHref = (t: string) => (teamOf(s, t) ? teamUrl(t) : undefined);
  const [view, setView] = useState<'tree' | 'end'>('tree');
  const tree = <Stages id={slug} play={cup} own={own} href={(m) => eventUrl(slug, m.id)} teamHref={teamHref} />;
  const end = series.forecast?.[0];
  if (!end) return tree;
  return (
    <>
      <Segments label="Ansicht" value={view} onChange={setView} options={[{ value: 'tree', label: 'Turnierbaum' }, { value: 'end', label: 'Prognose' }]} />
      {view === 'tree' ? <div class="below-segments">{tree}</div> : (
        <Chances goals={end.goals} own={own} rows={end.rows.map((r) => ({ team: cup.teams.find((t) => t.slug === r.name), chances: r.chances, href: teamHref(r.name) }))}>
          <p>Grundlage sind die Ergebnisse dieser Saison in der eigenen Liga und der Abstand zwischen den Ligen. Noch nicht ausgeloste Runden werden 10.000-mal ausgelost und durchgespielt.</p>
          <p>An 254 Pokalspielen früherer Jahre geprüft: genauer, als nur nach Liga und Heimrecht zu schätzen.</p>
        </Chances>
      )}
    </>
  );
}

/** Eine Begegnung: Ergebnis, Tore, Ort und das andere Spiel des Duells. */
export function CupMatch({ slug, id, cup }: { slug: string; id: string; cup: Cup }) {
  const m = cup.matches.find((x) => x.id === id);
  if (!m) return <Empty title="Spiel nicht gefunden" />;
  const name = (s: string) => cup.teams.find((t) => t.slug === s)?.name ?? 'Offen';
  const met = isOpen(cup.teams, m.home) || isOpen(cup.teams, m.away) ? [] : cup.matches.filter((x) => x.id !== m.id && [x.home, x.away].sort().join() === [m.home, m.away].sort().join());
  return (
    <div class="duel-page">
      <h1 class="sr">{name(m.home)} gegen {name(m.away)}</h1>
      <p class="round-name">{m.roundName}</p>
      <Duel match={m} league={cup} note={extraTime(m, cup.sport)} />
      {m.venue && <p class="round-name venue">{m.venue}</p>}
      {m.goals.length > 0 && cup.sport !== 'darts' && (
        <section><h2>Tore</h2><ol class="goals-list">{m.goals.map((g, i) => (
          <li key={i} class={g.side ?? ''}><span class="minute">{g.minute ? `${g.minute}′` : ''}</span><span class="who">{g.name ?? 'Unbekannt'}{g.note && <small> {g.note}</small>}</span><span class="score">{g.hs}:{g.as}</span></li>
        ))}</ol></section>
      )}
      {met.length > 0 && <section><h2>Im selben Turnier</h2><div class="list">{met.map((x) => <Pairing key={x.id} match={x} cup={cup} slug={slug} label={x.status === 'final' ? `${x.roundName}, ${day(x.utc)}` : x.roundName ?? undefined} dated />)}</div></section>}
    </div>
  );
}
