import { useEffect, useRef, useState } from 'preact/hooks';
import type { League } from '../lib/types';
import { divisionOf, isDivided, place } from '../lib/divisions';
import { rankHistory } from '../lib/table';
import { dayMonth } from '../lib/format';

const H = 200;
const PAD = { top: 12, right: 8, bottom: 24, left: 26 };

/** Tabellenplatz nach jedem Spiel, Platz 1 oben. */
export function RankChart({ league, slug }: { league: League; slug: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const data = rankHistory(league, slug, (until) => place(league, slug, until));
  if (data.length < 2) return <div ref={box}><p class="note">Der Verlauf erscheint ab dem zweiten Spiel.</p></div>;
  const n = isDivided(league) ? divisionOf(league, slug)!.teams.length : league.teams.length;
  const x = (i: number) => PAD.left + (i / (data.length - 1)) * (width - PAD.left - PAD.right);
  const y = (r: number) => PAD.top + ((r - 1) / (n - 1)) * (H - PAD.top - PAD.bottom);
  const ticks = n < 6 ? Array.from({ length: n }, (_, k) => k + 1) : [1, Math.round((n + 1) / 2), n];
  const i = at ?? data.length - 1;
  const d = data[i];
  const name = (s: string) => league.teams.find((t) => t.slug === s)!.short;
  const pick = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setAt(Math.max(0, Math.min(data.length - 1, Math.round(((px - PAD.left) / (width - PAD.left - PAD.right)) * (data.length - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (step) { e.preventDefault(); setAt(Math.max(0, Math.min(data.length - 1, i + step))); }
  };
  return (
    <div class="chart" ref={box}>
      <p class="readout" aria-live="polite">
        <strong>Platz {d.rank}</strong>
        <span>{at == null ? `nach ${d.played} Spielen${league.sport === 'basketball' || league.sport === 'american' ? '' : `, ${d.points} Punkte`}` : `${dayMonth(d.match.utc)}, ${name(d.match.home)} ${d.match.hs}:${d.match.as} ${name(d.match.away)}`}</span>
      </p>
      <svg width={width} height={H} role="img" tabIndex={0} aria-label={`Tabellenplatz im Saisonverlauf, aktuell Platz ${data.at(-1)!.rank} von ${n}`}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)} onKeyDown={key}>
        {ticks.map((t) => (
          <g key={t}>
            <line class="grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            <text class="tick" x={PAD.left - 8} y={y(t) + 4} text-anchor="end">{t}</text>
          </g>
        ))}
        <text class="tick" x={PAD.left} y={H - 4}>{dayMonth(data[0].match.utc)}</text>
        <text class="tick" x={width - PAD.right} y={H - 4} text-anchor="end">{dayMonth(data.at(-1)!.match.utc)}</text>
        {at != null && <line class="cross" x1={x(i)} x2={x(i)} y1={PAD.top} y2={H - PAD.bottom} />}
        <polyline class="line" points={data.map((p, k) => `${x(k)},${y(p.rank)}`).join(' ')} />
        <circle class="dot" cx={x(i)} cy={y(d.rank)} r={5} />
      </svg>
    </div>
  );
}
