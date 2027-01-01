import { useEffect, useRef, useState } from 'preact/hooks';
import type { League } from '../../lib/types';
import { ranking, show, type Metric } from '../../lib/metrics';
import { Icon } from '../../ui/icons';
import { seasonName, teamIn, type Pool } from './data';
import type { Picked } from './MetricSheet';
import { MetricSelect } from './PlayerStats';

const START: Record<string, [string, string]> = { p: ['ixg', 'g'], k: ['xga60', 'svp'], t: ['gf', 'ga'], scorer: ['games', 'g'] };
const PAD = { top: 12, right: 12, bottom: 24, left: 12 };

/** Die ganze Liga nach zwei frei gewählten Werten. Besser ist immer rechts und oben. */
export function Scatter({ pool, league, picked, full, onAdd }: { pool: Pool; league: League; picked: Picked[]; full: boolean; onAdd: (id: string) => void }) {
  const start = START[pool.metrics.some((m) => m.id === 'multi') ? 'scorer' : pool.kind];
  const [ids, setIds] = useState(start);
  const [at, setAt] = useState<string | null>(null);
  const [width, setWidth] = useState(353);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const metric = (i: 0 | 1) => pool.metrics.find((m) => m.id === ids[i]) ?? pool.metrics[i];
  const mx = metric(0), my = metric(1);
  const H = Math.min(400, Math.max(280, width * 0.9));
  const ys = new Map(ranking(pool.list, my).map((r) => [r.entity.id, r.value]));
  const dots = ranking(pool.list, mx).filter((r) => ys.has(r.entity.id)).map((r) => ({ entity: r.entity, a: r.value, b: ys.get(r.entity.id)! }));
  /* Jemand aus einer anderen Saison steht nicht in der Liste, gehört aber ins Bild. */
  for (const { entity } of picked) {
    const a = mx.value(entity.values), b = my.value(entity.values);
    if (a != null && b != null && Number.isFinite(a + b) && !dots.some((d) => d.entity.id === entity.id)) dots.push({ entity, a, b });
  }
  const scale = (m: Metric, v: number[], from: number, to: number) => {
    const lo = Math.min(...v), hi = Math.max(...v), gap = (hi - lo || 1) * 0.05;
    const map = (x: number) => { const f = (x - lo + gap) / (hi - lo + 2 * gap || 1); return from + (m.low ? 1 - f : f) * (to - from); };
    return { map, ends: m.low ? [hi, lo] : [lo, hi], mid: [...v].sort((p, q) => p - q)[v.length >> 1] };
  };
  const sx = scale(mx, dots.map((d) => d.a), PAD.left, width - PAD.right), sy = scale(my, dots.map((d) => d.b), H - PAD.bottom, PAD.top);
  const place = dots.map((d) => ({ ...d, x: sx.map(d.a), y: sy.map(d.b), color: picked.find((p) => p.entity.id === d.entity.id)?.color }));
  /* Namen an die Auswahl, liegen zwei fast gleichauf, rückt der untere nach. */
  const names = place.filter((d) => d.color).sort((a, b) => a.y - b.y).map((d) => ({ ...d, left: d.x > width * 0.55, ty: d.y + 5, year: picked.find((p) => p.entity.id === d.entity.id)?.year }));
  names.forEach((d, i) => { if (i && d.ty - names[i - 1].ty < 17) d.ty = names[i - 1].ty + 17; });
  const now = place.find((d) => d.entity.id === at) ?? place.find((d) => d.color);
  const pick = (e: PointerEvent) => {
    const r = box.current!.querySelector('svg')!.getBoundingClientRect();
    const near = place.map((d) => ({ d, far: Math.hypot(d.x - (e.clientX - r.left), d.y - (e.clientY - r.top)) })).sort((p, q) => p.far - q.far)[0];
    setAt(near && near.far < 36 ? near.d.entity.id : null);
  };
  const axis = (i: 0 | 1, m: Metric, word: string) => (
    <div class="axis"><span>{word}</span><label class="menu"><MetricSelect label={m.label} value={m.id} pool={pool} onChange={(id) => setIds(i ? [ids[0], id] : [id, ids[1]])} /><Icon name="updown" size={14} /></label></div>
  );
  return (
    <section class="scatter">
      <h2>Ganze Liga</h2>
      {axis(1, my, 'Hoch')}
      {axis(0, mx, 'Quer')}
      <div class="chart" ref={box}>
        <div class="picked" aria-live="polite">
          {now && <><span><b>{now.entity.name}</b><small>{teamIn(league, now.entity.team)?.short === now.entity.name ? '' : `${teamIn(league, now.entity.team)?.short}, `}{show(my, now.b)} / {show(mx, now.a)}</small></span>
            {!now.color && !full && <button type="button" class="text-button" onClick={() => onAdd(now.entity.id)}>Vergleichen</button>}</>}
        </div>
        {dots.length > 1 && (
          <svg width={width} height={H} role="img" aria-label={`${my.label} und ${mx.label} aller ${dots.length} ${pool.kind === 't' ? 'Teams' : 'Spieler'}`} onPointerDown={pick} onPointerMove={(e) => e.pointerType === 'mouse' && pick(e)}>
            <line class="grid" x1={sx.map(sx.mid)} x2={sx.map(sx.mid)} y1={PAD.top} y2={H - PAD.bottom} />
            <line class="grid" x1={PAD.left} x2={width - PAD.right} y1={sy.map(sy.mid)} y2={sy.map(sy.mid)} />
            {place.filter((d) => !d.color).map((d) => <circle key={d.entity.id} class="other" cx={d.x} cy={d.y} r={pool.kind === 'p' && dots.length > 40 ? 3.5 : 5} />)}
            {now && <circle class="ring" cx={now.x} cy={now.y} r={10} />}
            {place.filter((d) => d.color).map((d) => <circle key={d.entity.id} class="mine" cx={d.x} cy={d.y} r={6.5} style={{ fill: d.color }} />)}
            {names.map((d) => <text key={d.entity.id} class="who" x={d.x + (d.left ? -15 : 15)} y={d.ty} text-anchor={d.left ? 'end' : 'start'}>{d.entity.name}{d.year ? ` ${seasonName(d.year)}` : ''}</text>)}
            <text class="tick" x={PAD.left} y={H - 4}>{show(mx, sx.ends[0])}</text>
            <text class="tick" x={width - PAD.right} y={H - 4} text-anchor="end">{show(mx, sx.ends[1])}</text>
            <text class="tick" x={PAD.left} y={PAD.top}>{show(my, sy.ends[1])}</text>
            <text class="tick" x={PAD.left} y={H - PAD.bottom - 4}>{show(my, sy.ends[0])}</text>
          </svg>
        )}
      </div>
    </section>
  );
}
