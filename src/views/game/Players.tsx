import { useState } from 'preact/hooks';
import { num, signed } from '../../lib/format';
import type { GameFile, GameRow } from '../../lib/game';
import type { League, Match, Side } from '../../lib/types';
import { playerUrl } from '../../router';
import { Segments } from '../../ui/parts';

type Values = Record<string, number>;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const COLS: { id: string; head: string; title: string; value: (v: Values) => number; show?: (n: number) => string; wide?: boolean }[] = [
  { id: 'g', head: 'T', title: 'Tore', value: (v) => v.g },
  { id: 'a', head: 'V', title: 'Vorlagen', value: (v) => v.a1 + v.a2 },
  { id: 's', head: 'S', title: 'Schüsse aufs Tor', value: (v) => v.sog },
  { id: 'xg', head: 'xG', title: 'Erwartete Tore', value: (v) => v.ixg, show: (n) => num(n, 1) },
  { id: 'pm', head: '+/−', title: 'Plus/Minus', value: (v) => v.plus - v.minus, show: signed, wide: true },
  { id: 'toi', head: 'Zeit', title: 'Eiszeit', value: (v) => v.toi, show: clock },
];
const SHORT = 8;
/** Nur der Nachname, damit die Zahlen Platz haben. Gibt es ihn zweimal, mit erstem Buchstaben davor. */
const last = (name: string) => name.replace(/^\S+\s+/, '');
const brief = (name: string, all: GameRow[]) => (all.filter((p) => last(p.name) === last(name)).length > 1 ? `${name[0]}. ${last(name)}` : last(name));

export function Players({ game, match, league, own }: { game: GameFile; match: Match; league: League; own: string }) {
  const [side, setSide] = useState<Side>(match.home === own ? 'home' : 'away');
  const [sort, setSort] = useState<string | null>(null); // ohne Wahl nach Punkten
  const [all, setAll] = useState(false);
  const scale = game.scale ?? 1;
  const read = (row: GameRow, cols: string[]) => {
    const v: Values = Object.fromEntries(cols.map((c, i) => [c, row.v[i]]));
    return { ...row, v: { ...v, ...(v.ixg != null && { ixg: v.ixg * scale }), xga: v.xga * scale } as Values };
  };
  const by = COLS.find((c) => c.id === sort)?.value ?? ((v: Values) => v.g + v.a1 + v.a2);
  const skaters = game[side].p.map((r) => read(r, game.cols.p)).sort((a, b) => by(b.v) - by(a.v) || b.v.g - a.v.g || b.v.ixg - a.v.ixg);
  const goalies = game[side].k.map((r) => read(r, game.cols.k)).sort((a, b) => b.v.toi - a.v.toi);
  const short = (s: Side) => league.teams.find((t) => t.slug === match[s])!.short;
  return (
    <section><h2>Spieler</h2>
      <Segments label="Team" value={side} onChange={setSide} options={[{ value: 'home', label: short('home') }, { value: 'away', label: short('away') }]} />
      <table class="lineup">
        <thead><tr><th scope="col"><span class="sr">Name</span></th>{COLS.map((c) => (
          <th key={c.id} scope="col" class={c.wide ? 'wide' : undefined} aria-sort={sort === c.id ? 'descending' : undefined}>
            <button type="button" aria-label={`Nach ${c.title} sortieren`} title={c.title} onClick={() => setSort(sort === c.id ? null : c.id)}>{c.head}</button>
          </th>
        ))}</tr></thead>
        <tbody>{(all ? skaters : skaters.slice(0, SHORT)).map((p) => (
          <tr key={p.id}><th scope="row"><a class="name" href={playerUrl(match[side], p.id)}>{brief(p.name, game[side].p)}</a></th>
            {COLS.map((c) => { const n = c.value(p.v); return <td key={c.id} class={`${c.wide ? 'wide' : ''}${n === 0 ? ' nil' : ''}`}>{(c.show ?? String)(n)}</td>; })}
          </tr>
        ))}</tbody>
      </table>
      {skaters.length > SHORT && <button type="button" class="text-button" onClick={() => setAll(!all)}>{all ? 'Weniger' : `Alle ${skaters.length} Spieler`}</button>}
      <table class="lineup keepers">
        <thead><tr><th scope="col"><span class="sr">Torhüter</span></th><th scope="col">Paraden</th><th scope="col">Quote</th><th scope="col" title="Verhinderte Tore">Verhindert</th></tr></thead>
        <tbody>{goalies.map((k) => (
          <tr key={k.id}><th scope="row"><a class="name" href={playerUrl(match[side], k.id)}>{brief(k.name, game[side].k)}</a></th>
            <td>{k.v.sa - k.v.ga}</td><td>{k.v.sa ? `${num(((k.v.sa - k.v.ga) / k.v.sa) * 100, 1)} %` : '–'}</td><td>{signed(Math.round((k.v.xga - k.v.ga) * 10) / 10).replace('.', ',')}</td>
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
}
