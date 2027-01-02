import { useState } from 'preact/hooks';
import { num } from '../../lib/format';
import type { Shot } from '../../lib/game';
import type { Side } from '../../lib/types';

const RESULT: Record<number, string> = { 1: 'gehalten', 2: 'vorbei', 4: 'Tor' };

/** Das ganze Feld mit jedem nicht geblockten Schuss. Die Schüsse des Heimteams liegen links, so wie es überall links steht. Je größer der Punkt, desto besser die Chance, gefüllt ist ein Tor. */
export function Rink({ shots, own, names, scale }: { shots: Shot[]; own: Side; names: Record<Side, string>; scale: number }) {
  const [at, setAt] = useState<Shot | null>(null);
  const list = shots.filter((s) => s.result !== 3).sort((a, b) => Number(a.result === 4) - Number(b.result === 4));
  const picked = at && list.includes(at) ? at : null;
  const cx = (s: Shot) => -s.x;
  const radius = (s: Shot) => 0.55 + Math.sqrt(Math.min(0.5, s.xg)) * 1.7;
  const nearest = (e: MouseEvent) => {
    const svg = e.currentTarget as SVGSVGElement;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    const [best] = list.map((s) => ({ s, d: Math.hypot(cx(s) - p.x, s.y - p.y) })).sort((a, b) => a.d - b.d);
    setAt(best && best.d < 4 ? best.s : null);
  };
  const cls = (s: Side) => (s === own ? 'own' : 'other');
  return (
    <figure class="rink-map">
      <div class="rink-names"><span class={`team-key ${cls('home')}`}><i />{names.home}</span><span class={`team-key ${cls('away')}`}>{names.away}<i /></span></div>
      <svg viewBox="-30.3 -15.3 60.6 30.6" role="img" aria-label={`Schusskarte: ${list.length} Schüsse, davon ${list.filter((s) => s.result === 4).length} Tore`} onClick={nearest}>
        <g class="ice">
          <rect x="-30" y="-15" width="60" height="30" rx="8.5" />
          <path d="M0-15V15M-7.5-15V15M7.5-15V15M-26-13.9V13.9M26-13.9V13.9" />
          <circle r="4.5" /><circle cx="-20" cy="-7" r="4.5" /><circle cx="-20" cy="7" r="4.5" /><circle cx="20" cy="-7" r="4.5" /><circle cx="20" cy="7" r="4.5" />
          <path d="M-26-1.8A1.8 1.8 0 0 1-26 1.8M26-1.8A1.8 1.8 0 0 0 26 1.8" />
        </g>
        {list.map((s, i) => <circle key={i} class={`shot ${cls(s.side)}${s.result === 4 ? ' goal' : ''}${s === picked ? ' picked' : ''}`} cx={cx(s)} cy={s.y} r={radius(s)} />)}
      </svg>
      <figcaption aria-live="polite">{picked
        ? <><b>{picked.by}</b> {Math.max(1, Math.ceil(picked.time / 60))}. Min., {RESULT[picked.result]}{picked.xg > 0 && `, ${num(picked.xg * scale, 2)} erwartete Tore`}</>
        : <><span class="dot-key" /> Schuss <span class="dot-key full" /> Tor</>}</figcaption>
    </figure>
  );
}
