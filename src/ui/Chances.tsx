import type { ComponentChildren } from 'preact';
import type { Team } from '../lib/types';
import { percent } from '../views/Forecast';
import { Info, Logo } from './parts';

/** Chancen im Turnier, je Ziel eine Spalte, das letzte ist der Titel. `children`: Erklärung hinter dem Fragezeichen. */
export function Chances({ goals, rows, own, children }: { goals: string[]; rows: { team?: Team; seed?: number; chances: number[]; href?: string }[]; own?: string; children: ComponentChildren }) {
  return (
    <section class="chances">
      <div class="toolbar"><h3>Geschätzte Chancen</h3><Info title="Prognose">{children}</Info></div>
      <table class="standings">
        <thead><tr><th scope="col"><span class="sr">Name</span></th>{goals.map((g) => <th key={g} scope="col">{g}</th>)}</tr></thead>
        <tbody>{rows.map(({ team, seed, chances, href }) => {
          const body = <><Logo team={team} size={24} /><span class="name">{team?.short}{seed && <small class="seed-no"> {seed}</small>}</span></>;
          return (
            <tr key={team?.slug} class={team && team.slug === own ? 'own' : ''}>
              <th scope="row">{href ? <a class="club" href={href}>{body}</a> : <span class="club">{body}</span>}</th>
              {chances.map((p, i) => <td key={i} class={i === chances.length - 1 ? 'points' : ''}>{percent(p)}</td>)}
            </tr>
          );
        })}</tbody>
      </table>
    </section>
  );
}
