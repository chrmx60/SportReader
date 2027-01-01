import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { League, Match, Team } from '../lib/types';
import { dayMonth, day, suffix, time, weekday } from '../lib/format';
import { outcome, type Outcome } from '../lib/table';
import { activate, teamOf, useStore } from '../store';

export const Mark = ({ team }: { team?: Team }) => {
  const [a, b] = team?.colors ?? ['#8E8E93', '#C7C7CC'];
  return <span class="mark" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${a} 50%, ${b} 50%)` }} />;
};

export function Segments<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div class={`segments${options.length > 4 ? ' scrolls' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Vereinswechsel. Bei nur einem Verein gibt es nichts zu wechseln. */
export function TeamSwitch() {
  const s = useStore();
  if (s.followed.length < 2) return null;
  const all = s.followed.map((x) => teamOf(s, x)).filter(Boolean) as Team[];
  // Gleicher Ort in zwei Ligen (Augsburg, Augsburg): dann hilft nur der volle Name.
  const label = (t: Team) => (t.nick ? t.nick : all.filter((o) => o.short === t.short).length > 1 ? t.name : t.short);
  return <Segments label="Verein" value={s.active} onChange={activate} options={all.map((t) => ({ value: t.slug, label: label(t) }))} />;
}

const WORD: Record<Outcome, string> = { S: 'Sieg', U: 'Unentschieden', N: 'Niederlage' };
export const Result = ({ o }: { o: Outcome }) => <span class={`result r-${o}`} aria-label={WORD[o]} title={WORD[o]}>{o}</span>;

export const isLive = (m: Match) => m.status === 'live';

/** Spielzeile: Datum links, Mannschaften in der Mitte, Ergebnis oder Anstoß rechts. */
export function MatchRow({ match: m, league, own, onOpen }: { match: Match; league: League; own?: string; onOpen?: (m: Match) => void }) {
  const t = (slug: string) => league.teams.find((x) => x.slug === slug);
  const scored = m.hs != null;
  const side = (slug: string, goals: number | null, other: number | null) => (
    <span class={`side${scored && m.status === 'final' && goals! < other! ? ' lost' : ''}`}>
      <Mark team={t(slug)} />
      <span class="name">{t(slug)?.short}</span>
      {scored && <span class="goals">{goals}</span>}
    </span>
  );
  const body = (
    <>
      <span class="when">
        <span>{weekday(m.utc)}</span>
        <span>{dayMonth(m.utc)}</span>
      </span>
      <span class="sides">
        {side(m.home, m.hs, m.as)}
        {side(m.away, m.as, m.hs)}
      </span>
      <span class="state">
        {isLive(m) ? <span class="live">Live</span>
          : m.status === 'postponed' ? <span>verlegt</span>
          : m.status === 'scheduled' ? (m.tentative ? <span>Zeit offen</span> : <span class="clock">{time(m.utc)}</span>)
          : <>{own && <Result o={outcome(m, own)} />}{m.decided && <span>{suffix(m)}</span>}</>}
      </span>
    </>
  );
  return onOpen ? <button type="button" class="row match" onClick={() => onOpen(m)}>{body}</button> : <div class="row match">{body}</div>;
}

/** Große Anzeige in der Übersicht und im Detail. */
export function Scoreboard({ match: m, league, label }: { match: Match; league: League; label?: string }) {
  const t = (slug: string) => league.teams.find((x) => x.slug === slug);
  const line = (slug: string, goals: number | null, other: number | null) => (
    <div class={`line${m.status === 'final' && goals! < other! ? ' lost' : ''}`}>
      <Mark team={t(slug)} />
      <span class="name">{t(slug)?.name}</span>
      {goals != null && <span class="goals">{goals}</span>}
    </div>
  );
  return (
    <div class="scoreboard">
      <div class="meta">
        {label && <span>{label}</span>}
        <span>
          {isLive(m) ? <span class="live">Live</span>
            : m.status === 'postponed' ? 'verlegt, neuer Termin offen'
            : m.status === 'final' ? [day(m.utc), suffix(m)].filter(Boolean).join(', ')
            : `${day(m.utc)}, ${m.tentative ? 'Zeit offen' : time(m.utc)}`}
        </span>
      </div>
      {line(m.home, m.hs, m.as)}
      {line(m.away, m.as, m.hs)}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    document.documentElement.classList.add('locked');
    return () => document.documentElement.classList.remove('locked');
  }, []);
  return (
    <dialog ref={ref} class="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current!.close()}>
      <div class="sheet-body">
        <header>
          <h2>{title}</h2>
          <button type="button" class="text-button" onClick={() => ref.current!.close()}>Fertig</button>
        </header>
        <div class="sheet-content">{children}</div>
      </div>
    </dialog>
  );
}

export const Empty = ({ title, children }: { title: string; children?: ComponentChildren }) => (
  <div class="empty"><h2>{title}</h2>{children && <p>{children}</p>}</div>
);
