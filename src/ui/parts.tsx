import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { League, Match, Team } from '../lib/types';
import { logoUrl, seriesLogo, WHITE_LOGOS } from '../lib/club';
import { seriesOf } from '../lib/series';
import { resumes } from '../lib/live';
import type { Now } from '../lib/phase';
import { day, suffix, time } from '../lib/format';
import { outcome, type Outcome } from '../lib/table';
import { gameUrl } from '../router';
import { leagueInfo } from '../lib/leagues';
import { Icon, type IconName } from './icons';

/** Logo eines Vereins oder einer Sportart. Ohne Bild stehen die ersten Buchstaben da. */
export function Logo({ team, slug = team?.slug, size = 28 }: { team?: Team; slug?: string; size?: number }) {
  const [broken, setBroken] = useState(false);
  const scale = size > 60 ? 'small' : 'tiny';
  const series: { logo?: string; icon?: IconName; mark?: string; short: string } | undefined = slug && !team ? seriesOf(slug) ?? leagueInfo(slug) : undefined;
  const url = team?.flag ? `./flags/${team.flag}.svg` : series?.logo ? seriesLogo(series.logo, scale) : slug ? logoUrl(slug, scale, team?.logo) : null;
  return (
    <span class={`logo${team?.flag && !broken ? ' flag' : ''}${url && !broken && slug && WHITE_LOGOS.has(slug) ? ' white-logo' : ''}`} style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.34}px` }} aria-hidden="true">
      {url && !broken ? <img src={url} alt="" decoding="async" draggable={false} onError={() => setBroken(true)} /> : series?.icon ? <Icon name={series.icon} size={size * 0.72} /> : team?.open ? '' : (series?.mark ?? team?.code ?? team?.short ?? series?.short ?? '').slice(0, 3)}
    </span>
  );
}

export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const at = options.findIndex((o) => o.value === value);
  return (
    <div class="segments" role="group" aria-label={label} style={{ '--n': options.length, '--at': at }}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Auswahl als Text mit Pfeil, öffnet das Systemmenü. */
export function Menu<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <label class="menu">
      <span aria-hidden="true">{options.find((o) => o.value === value)?.label}</span>
      <Icon name="updown" size={14} />
      <select aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** Nur für wirklich Wichtiges, das sich nicht von selbst versteht. */
export function Info({ title, children }: { title: string; children: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" class="info-button" aria-label={`Hinweis: ${title}`} onClick={() => setOpen(true)}><Icon name="info" size={20} /></button>
      {open && <Sheet title={title} fit onClose={() => setOpen(false)}><div class="prose">{children}</div></Sheet>}
    </>
  );
}

const WORD: Record<Outcome, string> = { S: 'Sieg', U: 'Unentschieden', N: 'Niederlage' };
export const Result = ({ o }: { o: Outcome }) => <span class={`result r-${o}`} aria-label={WORD[o]}>{o}</span>;

/** Umgekehrte Farben heben es von Ergebnis, Link und Vereinsfarbe ab. */
export const Live = () => <span class="live">Live</span>;

/** Kennzeichnet in Tabellen, wer gerade spielt: der Stand aus Sicht des Teams, ohne bekannten Stand „Live“. Führt zum Spiel. */
export function Playing({ match: m, own, teams, href }: { match?: Match; own: string; teams: Team[]; href?: string }) {
  if (!m) return null;
  const home = m.home === own;
  const score = m.hs == null || m.as == null ? '' : home ? `${m.hs}:${m.as}` : `${m.as}:${m.hs}`;
  const label = `Spielt gerade gegen ${teams.find((t) => t.slug === (home ? m.away : m.home))?.short ?? 'Offen'}${score && `, ${score}`}`;
  return href ? <a class="live playing" href={href} aria-label={label}>{score || 'Live'}</a> : <span class="live playing" role="img" aria-label={label}>{score || 'Live'}</span>;
}

export const isLive = (m: Match) => m.status === 'live';
const find = (league: Pick<League, 'teams'>, slug: string) => league.teams.find((t) => t.slug === slug);

/** Spielzeile aus Sicht eines Vereins: nur der Gegner zählt. */
export function MatchRow({ match: m, league, own }: { match: Match; league: League; own: string }) {
  const home = m.home === own;
  const other = find(league, home ? m.away : m.home);
  const body = (
    <>
      <Logo team={other} size={36} />
      <span class="what"><span class="name">{other?.short}</span><small>{day(m.utc)}, {home ? 'Heim' : 'Auswärts'}{league.cup && `, ${league.short ?? league.name}`}</small></span>
      <span class="state">
        {isLive(m) ? <>{m.hs != null && <b>{m.hs}:{m.as}</b>}<Live /></>
          : m.status === 'postponed' ? <small>verlegt</small>
          : m.status === 'scheduled' ? !m.tentative && <span>{time(m.utc)}</span>
          : <><b>{m.hs}:{m.as}</b>{m.decided && <small>{suffix(m)}</small>}</>}
      </span>
      {m.status === 'final' && <Result o={outcome(m, own)} />}
    </>
  );
  return <a class="row match" href={gameUrl(own, m.id)}>{body}</a>;
}

/** Zustand eines laufenden Spiels: „Live“ mit Drittel und Minute. In der Pause steht die Pause selbst in der Kapsel. */
export function State({ now }: { now?: Now }) {
  const text = now?.pause ? resumes(now.pause) : now?.text.replace('. Min', '.\u00a0Min');
  return <>{now?.pause ? <span class="live pause">{now.text}</span> : <Live />}{text && <span class="now">{text}</span>}</>;
}

/** Große Anzeige: zwei Logos, dazwischen Uhrzeit oder Ergebnis. */
export function Duel({ match: m, league, note = suffix(m), now, under, what, own }: { match: Match; league: Pick<League, 'teams'>; note?: string; /** Spielabschnitt und Minute eines laufenden Spiels */ now?: Now; /** Zeile unter dem Namen, etwa der Platz */ under?: (slug: string) => string; /** Wettbewerb, wenn er nicht klar ist */ what?: string; /** dessen Logo beim Öffnen mitwächst */ own?: string }) {
  const side = (slug: string) => (
    <span class={`duel-side${slug === own ? ' own' : ''}`}><Logo team={find(league, slug)} size={72} /><span class="duel-name">{find(league, slug)?.short}{under?.(slug) && <small>{under(slug)}</small>}</span></span>
  );
  return (
    <span class="duel">
      {side(m.home)}
      <span class="duel-mid">
        {m.hs != null ? <strong>{m.hs}:{m.as}</strong> : m.status === 'scheduled' && !m.tentative ? <strong class="clock">{time(m.utc)}</strong> : null}
        <span>{isLive(m) ? <State now={now} /> : m.status === 'postponed' ? 'verlegt' : day(m.utc)}</span>
        {m.decided && <span>{note}</span>}
        {what && <span>{what}</span>}
      </span>
      {side(m.away)}
    </span>
  );
}

export function Sheet({ title, onClose, fit, children }: { title: string; onClose: () => void; fit?: boolean; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ y: number; dy: number } | null>(null);
  const close = () => {
    const d = ref.current;
    if (!d?.open) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return d.close();
    d.classList.add('closing');
    setTimeout(() => d.close(), 220);
  };
  useEffect(() => {
    ref.current!.showModal();
    ref.current!.focus({ preventScroll: true }); // sonst umrandet Safari „Fertig“
    document.documentElement.classList.add('locked');
    return () => document.documentElement.classList.remove('locked');
  }, []);
  /* Am Kopf nach unten ziehen schließt, wie auf iOS. */
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y);
    ref.current!.style.translate = `0 ${drag.current.dy}px`;
  };
  const release = () => {
    if (!drag.current) return;
    const far = drag.current.dy > 90;
    drag.current = null;
    if (far) close();
    else ref.current!.style.translate = '';
  };
  return (
    <dialog ref={ref} tabIndex={-1} class={`sheet${fit ? ' fit' : ''}`} aria-label={title} onClose={onClose}
      onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div class="sheet-body">
        <header onPointerDown={(e) => { if ((e.target as Element).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, dy: 0 }; }}
          onPointerMove={move} onPointerUp={release} onPointerCancel={release}>
          <h2>{title}</h2>
          <button type="button" class="text-button" onClick={close}>Fertig</button>
        </header>
        <div class="sheet-content">{children}</div>
      </div>
    </dialog>
  );
}

export const Empty = ({ title, children }: { title: string; children?: ComponentChildren }) => (
  <div class="empty"><h2>{title}</h2>{children && <p>{children}</p>}</div>
);
