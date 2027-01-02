import { useState } from 'preact/hooks';
import { KINDS, pushState, setWishes, wishes, type Kind, type Wishes } from '../../lib/push';
import { useStore } from '../../store';
import { useFavorites } from '../../ui/favorite';
import { Sheet } from '../../ui/parts';

const Toggle = ({ label, on, busy, onChange, children }: { label: string; on: boolean; busy: boolean; onChange: (on: boolean) => void; children?: preact.ComponentChildren }) => (
  <label class="row toggle">{children}<span class="name">{label}</span><input type="checkbox" role="switch" checked={on} disabled={busy} onChange={(e) => onChange(e.currentTarget.checked)} /></label>
);
const HINT = {
  install: 'Auf dem iPhone gibt es Mitteilungen nur in der App auf dem Home-Bildschirm. Tippe in Safari auf „Teilen“ und dann auf „Zum Home-Bildschirm“.',
  blocked: 'Mitteilungen sind für SportReader gesperrt. Erlaube sie in den Einstellungen deines Geräts.',
  unsupported: 'Dieser Browser kann keine Mitteilungen anzeigen.',
};

/** Welche Mitteilungen kommen und von welchen Vereinen. */
export function Notes({ onClose }: { onClose: () => void }) {
  const { followed } = useStore();
  const look = useFavorites();
  const [state, setState] = useState(pushState);
  const [w, setW] = useState(wishes);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const clubs = followed.map(look).filter((f) => f?.kind === 'club').map((f) => f!);
  const active = !!w && (w.goals || w.results || w.news);

  const change = async (next: Wishes) => {
    setW(next);
    setBusy(true);
    setFailed(false);
    await setWishes(next, followed).catch(() => setFailed(true));
    setW(wishes());
    setState(pushState());
    setBusy(false);
  };
  return (
    <Sheet title="Mitteilungen" fit onClose={onClose}>
      {state !== 'ok' ? <p class="notes-hint">{HINT[state]}</p>
        : !active ? <button type="button" class="big-button" disabled={busy} onClick={() => change({ goals: true, results: true, news: true, off: w?.off ?? [] })}>Mitteilungen einschalten</button>
        : <>
          <div class="list">{(Object.keys(KINDS) as Kind[]).map((k) => <Toggle key={k} label={KINDS[k]} on={w[k]} busy={busy} onChange={(on) => change({ ...w, [k]: on })} />)}</div>
          {clubs.length > 1 && <div><h3>Vereine</h3><div class="list">{clubs.map((c) => (
            <Toggle key={c.slug} label={c.name} on={!w.off.includes(c.slug)} busy={busy} onChange={(on) => change({ ...w, off: on ? w.off.filter((x) => x !== c.slug) : [...w.off, c.slug] })}>{c.picture(32)}</Toggle>
          ))}</div></div>}
        </>}
      {failed && <p class="notes-hint" role="alert">Das hat nicht geklappt. Prüfe deine Verbindung und versuche es noch einmal.</p>}
    </Sheet>
  );
}
