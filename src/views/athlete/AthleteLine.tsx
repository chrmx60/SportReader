import { aheadOf, outcomeOf, standingsOf, telling } from '../../lib/athlete';
import { athleteField, FIELDS } from '../../lib/athletes';
import { day, time } from '../../lib/format';
import { isOn, isRunning, isTimed, moment, type Series } from '../../lib/series';
import { athleteUrl } from '../../router';
import { useStore } from '../../store';
import { useFavorites } from '../../ui/favorite';
import { Live } from '../../ui/parts';

const FRESH = 3 * 864e5;
/** Sportler auf der Startseite: das frische Ergebnis, sonst der nächste Termin, sonst der Platz in der Wertung. */
export function AthleteLine({ slug }: { slug: string }) {
  const s = useStore();
  const f = useFavorites()(slug)!;
  const a = s.athletes[slug];
  const info = FIELDS[athleteField(slug)];
  const list = (info?.series ?? []).map((k) => s.series[k]).filter((x): x is Series => !!x);
  const ahead = a && aheadOf(slug, a, list);
  const next = ahead && !ahead.open ? ahead.events[0].event : undefined;
  const last = a && telling(a).find((r) => !r.on);
  const on = next?.sessions?.some((x) => isOn(x));
  const due = next && (isRunning(next) || day(moment(next)) === 'Heute');
  let sub = info?.sport ?? '', state;
  if (last && !due && Date.now() - Date.parse(last.e.end) < FRESH) {
    sub = [last.e.name, last.e.what?.replace(/ ?(Männer|Frauen)$/, '')].filter(Boolean).join(', ');
    state = <><b>{outcomeOf(last)}</b><small>{day(last.e.end)}</small></>;
  } else if (next) {
    sub = [next.name, next.what?.replace(/ ?(Männer|Frauen)$/, '')].filter(Boolean).join(', ');
    state = on ? <Live /> : isTimed(next) && !next.minor ? <><span>{day(moment(next))}</span><small>{time(moment(next))}</small></> : <span>{isRunning(next) && next.start.slice(0, 10) !== next.end.slice(0, 10) ? 'Läuft' : day(next.start)}</span>;
  } else if (a) {
    const top = standingsOf(slug, list)[0];
    if (top) { sub = top.table.name; state = <span>Platz {top.row.rank}</span>; }
  }
  return <a class="row match" href={athleteUrl(slug)}>{f.picture(40)}<span class="what"><span class="name">{f.name}</span><small class="name">{sub}</small></span><span class="state">{state}</span></a>;
}
