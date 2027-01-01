import { isKnockout } from '../../lib/cup';
import { day, time } from '../../lib/format';
import type { Cup, Match } from '../../lib/types';
import { eventUrl } from '../../router';
import { isLive, Live, Logo } from '../../ui/parts';
import './cup.css';

/** „n. E.“ im Fußball, „n. 7m“ im Handball */
export const extraTime = (m: Match, sport: Cup['sport']) => (m.decided === 'OT' ? 'n. V.' : m.decided === 'SO' ? (sport === 'football' ? 'n. E.' : sport === 'handball' ? 'n. 7m' : 'n. P.') : '');

/** Begegnung als Zeile, beide Teams gleichrangig. `label`: Runde oder Tag, wenn er nicht schon darüber steht. */
export function Pairing({ match: m, cup, slug = '', href = eventUrl(slug, m.id), label, dated }: { match: Match; cup: Pick<Cup, 'teams' | 'sport'>; slug?: string; /** statt der Seite im Turnier */ href?: string; label?: string; dated?: boolean }) {
  const team = (s: string) => cup.teams.find((t) => t.slug === s);
  const [home, away] = [team(m.home), team(m.away)];
  const when = m.tentative ? '' : time(m.utc);
  const state = isLive(m) ? <Live /> : m.status === 'postponed' ? <small>verlegt</small>
    : m.status === 'final' ? null
    : dated ? <><span>{day(m.utc)}</span>{when && <small>{when}</small>}</> : <span>{when}</span>;
  if ((!home || home.open) && (!away || away.open)) return <div class="row pairing"><span class="teams open">{m.roundName}</span><span class="state">{state}</span></div>;
  const over = m.status === 'final' && m.hs !== m.as;
  return (
    <a class="row pairing" href={href}>
      <span class="teams">
        {label && <small>{label}</small>}
        {([[home, m.hs, m.as], [away, m.as, m.hs]] as const).map(([t, own, other], i) => (
          <span key={i} class={`side${over && own != null && other != null ? (own > other ? ' won' : isKnockout(m) ? ' lost' : '') : ''}${t?.open ? ' open' : ''}`}>
            <Logo team={t} size={24} /><span class="name">{t?.short ?? 'Offen'}</span>{own != null && <span class="goals">{over && m.decided && own > other! && <small>{extraTime(m, cup.sport)}</small>}<b>{own}</b></span>}
          </span>
        ))}
      </span>
      {m.status !== 'final' && <span class="state">{state}</span>}
    </a>
  );
}
