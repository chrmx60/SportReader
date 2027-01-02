import { useEffect, useState } from 'preact/hooks';
import { useStore } from '../../store';
import './athlete.css';

export interface FaceOf { name: string; image?: string; flag?: string }

/** Was das Gerät über die Gesichter schon weiß, damit die Startseite sofort vollständig ist. */
let known: Record<string, FaceOf> = {};
try { known = JSON.parse(localStorage.getItem('faces') ?? '{}') ?? {}; } catch { /* beschädigter Eintrag */ }
export function faceOf(slug: string, a?: FaceOf | null): FaceOf | undefined {
  if (!a) return known[slug];
  const { name, image, flag } = a, old = known[slug];
  if (old?.name !== name || old.image !== image || old.flag !== flag) {
    known = Object.fromEntries([[slug, { name, image, flag }], ...Object.entries(known).filter(([k]) => k !== slug)].slice(0, 60));
    try { localStorage.setItem('faces', JSON.stringify(known)); } catch { /* privater Modus */ }
  }
  return known[slug];
}

/** Rundes Bild eines Sportlers, wie ein Logo. Ohne Foto die Flagge, sonst die Anfangsbuchstaben. */
export function Face({ slug, of, size = 36 }: { slug: string; of?: FaceOf; size?: number }) {
  const s = useStore();
  const a = of ?? faceOf(slug, s.athletes[slug]);
  const [tries, setTries] = useState(0);
  useEffect(() => setTries(0), [a?.image]);
  const style = { width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.36}px` };
  // Commons bremst bei vielen Aufrufen, deshalb ein zweiter Versuch.
  if (a?.image && tries < 2) return <span class="face" style={style} aria-hidden="true"><img key={tries} alt="" decoding="async" loading="lazy" draggable={false} src={`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(a.image)}?width=${size > 44 ? 250 : 120}`} onError={() => setTimeout(() => setTries((n) => n + 1), tries ? 0 : 2500)} /></span>;
  if (a?.flag) return <span class="logo flag" style={style} aria-hidden="true"><img src={`./flags/${a.flag}.svg`} alt="" draggable={false} /></span>;
  return <span class="face" style={style} aria-hidden="true">{a?.name.split(' ').filter((_, i, w) => !i || i === w.length - 1).map((w) => w[0]).join('')}</span>;
}
