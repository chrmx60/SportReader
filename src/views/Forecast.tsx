import { useState } from 'preact/hooks';
import type { Forecast as Values, League, Target, Team } from '../lib/types';
import { num } from '../lib/format';
import { teamUrl } from '../router';
import { useStore } from '../store';
import { Info, Logo, Menu } from '../ui/parts';
import { PlayoffTree } from './PlayoffTree';
import type { ViewProps } from './Team';
import './forecast.css';

const chance = (f: Values, t: Target) => (t.stage ? f[t.stage] ?? 0 : f.ranks.slice((t.from ?? 1) - 1, t.to).reduce((a, b) => a + b, 0));
const allowed = (team: Team, t: Target) => t.reserves !== false || !/ II$/.test(team.name);
/** Nie 0 oder 100 %, solange gespielt wird: Genauer ist eine Schätzung nicht. */
export const percent = (p: number) => (p < 0.01 ? '< 1 %' : p > 0.99 ? '> 99 %' : `${num(p * 100, 0)} %`);

/** Gleich angezeigte Chancen ordnet die Tabelle nach Punkten. */
const shownAs = (p: number) => (p < 0.01 ? 0 : p > 0.99 ? 100 : Math.round(p * 100));

/** Häufigkeit jedes Platzes am Saisonende. */
function Places({ values, league }: { values: Values; league: League }) {
  const top = values.ranks.indexOf(Math.max(...values.ranks));
  const [at, setAt] = useState<number | null>(null);
  const i = at ?? top;
  const n = values.ranks.length;
  const move = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (step) { e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, i + step))); }
  };
  const pick = (e: PointerEvent) => {
    const box = (e.currentTarget as Element).getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - box.left) / box.width) * n))));
  };
  return (
    <>
      <p class="places-now" aria-live="polite"><strong>Platz {i + 1}</strong><span>{percent(values.ranks[i])}</span></p>
      <div class="places" role="img" tabIndex={0} aria-label={`Platz am Saisonende, am häufigsten Platz ${top + 1} von ${n}`}
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={move}>
        {values.ranks.map((p, k) => (
          <span key={k} class={k === i ? 'on' : ''}><i style={{ height: `${(p / values.ranks[top]) * 100}%` }} />
            <small>{k === 0 || k === n - 1 || (k + 1) % 5 === 0 && n - 1 - k > 1 ? k + 1 : ''}</small></span>
        ))}
      </div>
    </>
  );
}

/** Ohne vollständige frühere Saisons (docs/sportarten.md) */
const UNTESTED = ['bl1-frauen', 'uel', 'uecl'];

export function Forecast({ slug, league }: Pick<ViewProps, 'slug' | 'league'>) {
  const { followed } = useStore();
  const goals = league.goals ?? [];
  const [which, setWhich] = useState('0');
  const all = league.forecast!;
  const own = all[slug];
  const games = league.sport === 'basketball' || league.sport === 'american'; // dort zählen Siege, nicht Punkte
  const goal = goals[Number(which)];
  const rows = league.teams.filter((t) => all[t.slug] && allowed(t, goal))
    .map((team) => ({ team, points: all[team.slug].points, p: chance(all[team.slug], goal) }))
    .sort((a, b) => shownAs(b.p) - shownAs(a.p) || b.points - a.points);
  return (
    <div class="forecast">
      {own && (
        <section>
          <div class="toolbar">
            <h2>Geschätzte Chancen</h2>
            <Info title="Prognose">
              <p>Der Rest der Saison wird {league.sport === 'american' ? '2.000' : '10.000'}-mal durchgespielt. Grundlage sind die Ergebnisse dieser Saison, in der DEL auch die Schüsse. Verletzungen und Wechsel fehlen.</p>
              {UNTESTED.includes(league.key) ? <p>Für diesen Wettbewerb fehlen frühere Saisons zum Prüfen. Gerechnet wird wie in den anderen.</p>
                : <p>An früheren Saisons geprüft: Was hier mit 70 % steht, trat dort auch in rund 7 von 10 Fällen ein.{goals.some((g) => g.stage === 'title') && ' Bei Finale und Titel gibt es dafür zu wenige Beispiele, diese Chancen sind unsicherer.'}</p>}
              {league.key === 'hbl' && <p>Wie viele Vereine in die Champions League dürfen, entscheidet der europäische Verband jedes Jahr. Gerechnet wird mit zwei.</p>}
              {/^regio-(bayern|nord)$/.test(league.key) && <p>Der Meister steigt nicht direkt auf, sondern spielt zweimal gegen den Meister der Regionalliga {league.key === 'regio-nord' ? 'Bayern' : 'Nord'}. Beide Ligen gelten dabei als gleich stark.</p>}
            </Info>
          </div>
          <div class="list">{goals.filter((g) => allowed(league.teams.find((t) => t.slug === slug)!, g)).map((g) => <div key={g.label} class="row"><span>{g.label}</span><b>{percent(chance(own, g))}</b></div>)}</div>
        </section>
      )}
      {league.bracket && <PlayoffTree league={league} tree={league.bracket} own={slug} />}
      {own && Math.max(...own.ranks) < 1 && <section><h2>{league.conferences ? 'Platz in der Division' : 'Platz am Saisonende'}</h2><Places key={slug} values={own} league={league} /></section>}
      <section>
        <div class="toolbar"><h2>Alle Vereine</h2><Menu label="Ziel" value={which} onChange={setWhich} options={goals.map((g, i) => ({ value: String(i), label: g.label }))} /></div>
        <table class="standings">
          <thead><tr><th scope="col"><span class="sr">Verein</span></th><th scope="col">{games ? <abbr title="Siege am Saisonende, geschätzt">S</abbr> : <abbr title="Punkte am Saisonende, geschätzt">Pkt</abbr>}</th><th scope="col">Chance</th></tr></thead>
          <tbody>
            {rows.map(({ team, points, p }) => (
              <tr key={team.slug} class={(slug ? team.slug === slug : followed.includes(team.slug)) ? 'own' : ''}>
                <th scope="row"><a class="club" href={teamUrl(team.slug)}><Logo team={team} size={28} /><span class="name">{team.short}</span></a></th>
                <td>{games ? Math.round(points / 2) : points}</td><td class="points">{percent(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
