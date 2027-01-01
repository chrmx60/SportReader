import { ranking, type Entity, type Metric } from '../../lib/metrics';

/** Ein Strich je Team oder Spieler der Liga, rechts ist besser. Die Auswahl steht als Punkt darauf. */
export function Strip({ metric, list, picked }: { metric: Metric; list: Entity[]; picked: { entity: Entity; color: string }[] }) {
  const all = ranking(list, metric).map((r) => r.value);
  const marks = picked.map((p) => ({ ...p, value: metric.value(p.entity.values) })).filter((p): p is typeof p & { value: number } => p.value != null && Number.isFinite(p.value));
  const values = [...all, ...marks.map((m, i) => m.value)];
  if (!values.length) return <div class="strip" />;
  const min = Math.min(...values), max = Math.max(...values);
  const x = (v: number) => { const f = max === min ? 0.5 : (v - min) / (max - min); return (metric.low ? 1 - f : f) * 100; };
  /* Fast gleiche Werte nebeneinander zeigen statt übereinander. */
  const nudge = (i: number) => marks.slice(0, i).filter((m) => Math.abs(x(m.value) - x(marks[i].value)) < 2).length * 7;
  return (
    <div class="strip" aria-hidden="true">
      <svg viewBox="0 0 100 12" preserveAspectRatio="none"><path d={[...new Set(all.map((v) => x(v).toFixed(1)))].map((p) => `M${p} 1V11`).join('')} /></svg>
      {marks.map((m, i) => <i key={m.entity.id} style={{ left: `${x(m.value)}%`, background: m.color, translate: `${nudge(i) * (x(m.value) > 90 ? -1 : 1)}px` }} />)}
    </div>
  );
}
