import { useState } from 'preact/hooks';
import type { Match } from '../lib/types';
import { counts, matchesOf, outcome, scorers, standings, streak, type Row } from '../lib/table';
import { num } from '../lib/format';
import { leagueOf, useStore } from '../store';
import { Empty, Result } from '../ui/parts';
import { MatchSheet } from '../ui/MatchSheet';
import { RankChart } from '../ui/RankChart';

export function Stats() {
  const s = useStore();
  const league = leagueOf(s, s.active);
  const [open, setOpen] = useState<Match | null>(null);
  if (!league) return null;
  const slug = s.active;
  const played = matchesOf(league, slug).filter(counts);
  if (!played.length) return <Empty title="Noch keine Statistik">Sie beginnt mit dem ersten Ergebnis der Saison.</Empty>;

  const table = standings(league);
  const row = (rows: Row[]) => rows.find((r) => r.slug === slug)!;
  const all = row(table);
  const home = row(standings(league, 'home'));
  const away = row(standings(league, 'away'));
  const clean = (x: string) => matchesOf(league, x).filter((m) => counts(m) && (m.home === x ? m.as : m.hs) === 0).length;
  const active = table.filter((r) => r.played);
  /** Rang im Ligavergleich, gleiche Werte teilen sich den Platz. */
  const rank = (value: (r: Row) => number, high = true) => {
    const own = value(all);
    return 1 + active.filter((r) => (high ? value(r) > own + 1e-9 : value(r) < own - 1e-9)).length;
  };
  const metrics: [string, string, number][] = [
    ['Punkte pro Spiel', num(all.points / all.played), rank((r) => r.points / r.played)],
    ['Tore pro Spiel', num(all.gf / all.played), rank((r) => r.gf / r.played)],
    ['Gegentore pro Spiel', num(all.ga / all.played), rank((r) => r.ga / r.played, false)],
    ['Spiele ohne Gegentor', String(clean(slug)), rank((r) => clean(r.slug))],
  ];
  const run = streak(league, slug)!;
  const games = (n: number) => `${n} ${n === 1 ? 'Spiel' : 'Spiele'}`;
  const runText = run.kind === 'S' ? `${run.count} ${run.count === 1 ? 'Sieg' : 'Siege'}` : run.kind === 'N' ? `${run.count} ${run.count === 1 ? 'Niederlage' : 'Niederlagen'}` : run.kind === 'U' ? `${run.count} Unentschieden` : `${games(run.count)} ${run.kind}`;
  const top = scorers(league, slug).slice(0, 10);
  const perGame = (r: Row) => (r.played ? num(r.points / r.played) : '–');
  const record = (r: Row) => (league.sport === 'hockey' ? `${r.won + r.wonOT}–${r.lost + r.lostOT}` : `${r.won}–${r.drawn}–${r.lost}`);

  return (
    <div class="columns">
      <div>
        <section><h2>Tabellenplatz</h2><RankChart key={slug} league={league} slug={slug} /></section>
        <section>
          <h2>Form</h2>
          <div class="list">
            <div class="row form">
              <span>Letzte fünf</span>
              <span class="results">{played.slice(-5).map((m) => <button key={m.id} type="button" onClick={() => setOpen(m)}><Result o={outcome(m, slug)} /></button>)}</span>
            </div>
            <div class="row"><span>Aktuelle Serie</span><span class="num">{runText}</span></div>
          </div>
        </section>
      </div>
      <div>
        <section>
          <h2>Im Ligavergleich</h2>
          <table class="plain">
            <thead><tr><th scope="col"><span class="sr">Wert</span></th><th scope="col">Wert</th><th scope="col">Rang</th></tr></thead>
            <tbody>{metrics.map(([k, v, r]) => <tr key={k}><th scope="row">{k}</th><td class="strong">{v}</td><td>{r}.</td></tr>)}</tbody>
          </table>
        </section>
        <section>
          <h2>Heim und auswärts</h2>
          <table class="plain">
            <thead><tr><th scope="col"><span class="sr">Wert</span></th><th scope="col">Heim</th><th scope="col">Auswärts</th></tr></thead>
            <tbody>
              <tr><th scope="row">{league.sport === 'hockey' ? 'Siege–Niederlagen' : 'Siege–Remis–Niederlagen'}</th><td>{record(home)}</td><td>{record(away)}</td></tr>
              <tr><th scope="row">Tore</th><td>{home.gf}:{home.ga}</td><td>{away.gf}:{away.ga}</td></tr>
              <tr><th scope="row">Punkte pro Spiel</th><td>{perGame(home)}</td><td>{perGame(away)}</td></tr>
            </tbody>
          </table>
        </section>
        <section>
          <h2>Torschützen</h2>
          {top.length ? (
            <ol class="list">{top.map((p) => <li key={p.name} class="row"><span>{p.name}</span><span class="num">{p.goals}</span></li>)}</ol>
          ) : <p class="note">Für die {league.name} gibt es keine freie Quelle mit Torschützen.</p>}
        </section>
      </div>
      {open && <MatchSheet match={open} league={league} onClose={() => setOpen(null)} />}
    </div>
  );
}
