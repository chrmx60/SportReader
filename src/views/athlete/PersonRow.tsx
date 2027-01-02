import type { ComponentChildren } from 'preact';
import { athleteSlug, isTeamwork } from '../../lib/athletes';
import { athleteUrl } from '../../router';

/** Mannschaften, Länder und Paare haben keine eigene Seite. Im Radsport steht ein Team ohne Land da. */
export function personUrl(series: string, name: string, { title, sub }: { title?: string; sub?: string } = {}) {
  const slug = athleteSlug(series, name);
  if (!slug || title?.split(' ').some((_, i, w) => isTeamwork(w.slice(i).join(' '))) || !name.includes(' ') || / und | & |^Nr\. \d/.test(name) || (series === 'radsport' && !sub)) return undefined;
  return athleteUrl(slug);
}

/** Zeile einer Wertung oder Ergebnisliste. Wer eine Seite hat, ist antippbar. */
export function PersonRow({ series, name, sub, title, children }: { series: string; name: string; sub?: string; /** Wertung oder Wettbewerb */ title?: string; children: ComponentChildren }) {
  const url = personUrl(series, name, { title, sub });
  return <li>{url ? <a class="row" href={url}>{children}</a> : <div class="row">{children}</div>}</li>;
}
