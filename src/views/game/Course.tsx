import { useEffect, useRef, useState } from 'preact/hooks';
import type { GameFile } from '../../lib/game';
import { num } from '../../lib/format';
import type { League, Match, Side } from '../../lib/types';
import { Info } from '../../ui/parts';

const H = 190;
const PAD = { top: 12, right: 8, bottom: 24, left: 22 };
const SIDES: Side[] = ['home', 'away'];

/** Aufsummierte erwartete Tore beider Teams, Punkte sind Tore. Der eigene Verein trägt die Vereinsfarbe. */
export function Course({ game, match: m, league, own }: { game: GameFile; match: Match; league: League; own: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(350);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const xg = { home: [0, ...game.xg.home], away: [0, ...game.xg.away] };
  const scale = game.scale ?? 1;
  const end = xg.home.length - 1;
  const top = Math.max(2, Math.ceil(Math.max(xg.home[end], xg.away[end]) * scale));
  const x = (min: number) => PAD.left + (min / end) * (width - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - ((v * scale) / top) * (H - PAD.top - PAD.bottom);
  const upTo = Math.min(end, game.minute ?? end); // läuft das Spiel noch, endet die Linie jetzt
  const i = Math.min(upTo, at ?? upTo);
  const name = (side: Side) => league.teams.find((t) => t.slug === m[side])!.short;
  const cls = (side: Side) => (m[side] === own ? 'own' : 'other');
  const path = (side: Side) => xg[side].slice(0, upTo + 1).map((v, k) => (k ? `H${x(k)}V${y(v)}` : `M${x(0)} ${y(0)}`)).join('');
  const pick = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(upTo, Math.round(((px - PAD.left) / (width - PAD.left - PAD.right)) * end))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (step) { e.preventDefault(); setAt(Math.max(0, Math.min(upTo, i + step))); }
  };
  const order = [...SIDES].sort((a) => (m[a] === own ? 1 : -1)); // eigene Linie liegt oben
  return (
    <section>
      <div class="section-head"><h2>Erwartete Tore</h2>
        <Info title="Erwartete Tore"><p>Erwartete Tore schätzen für jeden Schuss, wie oft er im Schnitt ins Tor geht, nach Entfernung, Winkel, Nachschuss und Überzahl. Punkte auf der Linie sind Tore.</p></Info>
      </div>
      <div class="chart course" ref={box}>
        <p class="readout" aria-live="polite">
          {SIDES.map((side) => <span key={side} class={`team-key ${cls(side)}`}><i />{name(side)} <b>{num(xg[side][i] * scale, 1)}</b></span>)}
          {at != null && <span class="when">{at}. Min.</span>}
        </p>
        <svg width={width} height={H} role="img" tabIndex={0} aria-label={`Erwartete Tore: ${SIDES.map((s) => `${name(s)} ${num(xg[s][end] * scale, 1)}`).join(', ')}`}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
          {Array.from({ length: top + 1 }, (_, v) => v).filter((v) => top < 5 || v % 2 === 0).map((v) => (
            <g key={v}><line class="grid" x1={PAD.left} x2={width - PAD.right} y1={y(v / scale)} y2={y(v / scale)} /><text class="tick" x={PAD.left - 8} y={y(v / scale) + 4} text-anchor="end">{v}</text></g>
          ))}
          {[20, 40, 60].filter((t) => t < end).map((t) => <line key={t} class="grid" x1={x(t)} x2={x(t)} y1={PAD.top} y2={H - PAD.bottom} />)}
          {[1, 2, 3].map((d) => <text key={d} class="tick" x={x(d * 20 - 10)} y={H - 4} text-anchor="middle">{width < 340 ? `${d}.` : `${d}. Drittel`}</text>)}
          {at != null && <line class="cross" x1={x(i)} x2={x(i)} y1={PAD.top} y2={H - PAD.bottom} />}
          {order.map((side) => <path key={side} class={`line ${cls(side)}`} d={path(side)} />)}
          {order.flatMap((side) => game.goals.filter((g) => g.side === side).map((g) => {
            const min = Math.min(end, Math.ceil(g.time / 60));
            return <circle key={`${side}${g.time}`} class={`dot ${cls(side)}`} cx={x(min)} cy={y(xg[side][min])} r={5} />;
          }))}
        </svg>
      </div>
    </section>
  );
}
