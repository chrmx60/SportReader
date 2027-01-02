import { useRef, useState } from 'preact/hooks';
import { follow, shareUrl, useStore } from '../../store';
import { useFavorites } from '../../ui/favorite';
import { Icon } from '../../ui/icons';
import { Sheet } from '../../ui/parts';

const HEIGHT = 60;

/** Favoriten ordnen und entfernen. Ziehen am Griff verschiebt, mit der Tastatur die Pfeiltasten. */
export function Favorites({ onClose }: { onClose: () => void }) {
  const { followed } = useStore();
  const look = useFavorites();
  const [copied, setCopied] = useState(false);
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const start = useRef(0);
  const to = drag ? Math.max(0, Math.min(followed.length - 1, drag.from + Math.round(drag.dy / HEIGHT))) : 0;
  const move = (from: number, at: number) => {
    if (at < 0 || at >= followed.length || at === from) return;
    const list = [...followed];
    list.splice(at, 0, ...list.splice(from, 1));
    follow(list);
  };
  const shift = (i: number) => (!drag ? 0 : i === drag.from ? drag.dy : i > drag.from && i <= to ? -HEIGHT : i < drag.from && i >= to ? HEIGHT : 0);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'SportReader', url: shareUrl() });
      else { await navigator.clipboard.writeText(shareUrl()); setCopied(true); }
    } catch { /* abgebrochen */ }
  };
  return (
    <Sheet title="Favoriten" fit onClose={onClose}>
      <ul class={`arrange${drag ? ' dragging' : ''}`}>{followed.map((slug, i) => {
        const f = look(slug), name = f?.name ?? slug;
        return (
          <li key={slug} class={drag?.from === i ? 'held' : ''} style={{ height: `${HEIGHT}px`, transform: `translateY(${shift(i)}px)` }}>
            <button type="button" class="icon-button remove" aria-label={`${name} entfernen`} onClick={() => follow(followed.filter((x) => x !== slug))}><Icon name="remove" size={24} /></button>
            {f?.picture(32)}<span class="name">{name}</span>
            <button type="button" class="icon-button grip" aria-label={`${name} verschieben, Platz ${i + 1} von ${followed.length}`}
              onKeyDown={(e) => { const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (by) { e.preventDefault(); move(i, i + by); } }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = e.clientY; setDrag({ from: i, dy: 0 }); }}
              onPointerMove={(e) => drag && setDrag({ from: drag.from, dy: e.clientY - start.current })}
              onPointerUp={() => { if (drag) move(drag.from, to); setDrag(null); }} onPointerCancel={() => setDrag(null)}><Icon name="grip" size={22} /></button>
          </li>
        );
      })}</ul>
      {followed.length > 0 && <button type="button" class="big-button" onClick={share}>{copied ? 'Link kopiert' : 'Auswahl teilen'}</button>}
    </Sheet>
  );
}
