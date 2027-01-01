import { useEffect, useRef, useState } from 'preact/hooks';
import { ago } from '../lib/format';
import { refresh } from '../store';

const TRIGGER = 60; // ab dieser Höhe lädt Loslassen
const REST = 56; // Höhe, solange geladen wird
/** Je weiter man zieht, desto schwerer wird es. */
const resist = (dy: number) => 150 * (1 - Math.exp(-dy / 220));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Am oberen Rand nach unten ziehen lädt neu, auch in der App auf dem Home-Bildschirm, wo Safari das nicht anbietet.
 * Nur dabei steht da, wie alt die Daten sind (`at`).
 */
export function Pull({ at, also }: { at?: string; /** was zusätzlich zu laden ist */ also?: () => Promise<unknown> }) {
  const extra = useRef(also);
  extra.current = also;
  const box = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'idle' | 'pull' | 'load' | 'done' | 'failed'>('idle');
  useEffect(() => {
    const el = box.current!;
    let from: { x: number; y: number } | null = null;
    let height = 0, pulling = false, busy = false, alive = true;
    const size = (h: number, ease: boolean) => {
      height = h;
      el.style.transition = ease ? '' : 'none';
      el.style.height = `${h}px`;
      el.style.setProperty('--pulled', String(Math.min(1, h / TRIGGER)));
    };
    const begin = (e: TouchEvent) => {
      from = null;
      if (busy || e.touches.length > 1 || scrollY > 0 || document.documentElement.classList.contains('locked')) return;
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x, dy = e.touches[0].clientY - from.y;
      if (!pulling) {
        // Kleines Zittern beim Tippen ist noch kein Ziehen.
        if (Math.hypot(dx, dy) < 5) return;
        if (dy <= Math.abs(dx) || !e.cancelable) { from = null; return; }
        pulling = true;
        setPhase('pull');
      }
      e.preventDefault(); // sonst federt iOS zusätzlich
      size(resist(Math.max(0, dy)), false);
    };
    const end = async (e: TouchEvent) => {
      from = null;
      if (!pulling) return;
      pulling = false;
      if (height < TRIGGER || e.type === 'touchcancel') return size(0, true);
      busy = true;
      size(REST, true);
      setPhase('load');
      const [ok] = await Promise.all([refresh(), wait(600), extra.current?.()]);
      if (!alive) return;
      setPhase(ok ? 'done' : 'failed');
      await wait(1100);
      if (!alive) return;
      size(0, true);
      busy = false;
    };
    addEventListener('touchstart', begin, { passive: true });
    addEventListener('touchmove', move, { passive: false });
    addEventListener('touchend', end);
    addEventListener('touchcancel', end);
    return () => {
      alive = false;
      removeEventListener('touchstart', begin); removeEventListener('touchmove', move);
      removeEventListener('touchend', end); removeEventListener('touchcancel', end);
    };
  }, []);
  const text = phase === 'failed' ? 'Keine Verbindung' : at ? `Stand ${ago(at)}` : '';
  return (
    <div ref={box} class={`pull ${phase}`}>
      <div>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <line key={i} x1="12" y1="2.5" x2="12" y2="7.5" transform={`rotate(${i * 45} 12 12)`} style={{ '--i': i }} />)}</svg>
        <span role="status">{phase !== 'idle' && text}</span>
      </div>
    </div>
  );
}
