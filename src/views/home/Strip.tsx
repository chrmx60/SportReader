import { useLayoutEffect, useRef } from 'preact/hooks';
import { catalog } from '../../lib/catalog';
import { back, replace } from '../../router';
import { useStore } from '../../store';

/** Große Titelzeile zum Wischen: Heute und die Sportarten. Sie steht auf der Startseite und auf jeder Sportart. */
export function Strip({ at }: { at?: string }) {
  const s = useStore();
  const row = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (on && at) row.current!.parentElement!.scrollLeft = on.offsetLeft - 20;
  }, [at, !!s.index]);
  // Zwischen Sportarten wechselt die Ansicht, ohne den Weg zurück zu verlängern.
  const go = (url: string) => (e: MouseEvent) => { if (at && url.startsWith('#/sportart/')) { e.preventDefault(); replace(url); } };
  return (
    <nav class="titles" aria-label="Sportarten">
      <ul ref={row}>
        <li><a href="#/" aria-current={at ? undefined : 'page'} onClick={(e) => { e.preventDefault(); if (at) back(); else scrollTo({ top: 0, behavior: 'smooth' }); }}>Heute</a></li>
        {catalog(s.index, s.followed).map((x) => <li key={x.id}><a href={x.url} aria-current={x.id === at ? 'page' : undefined} onClick={go(x.url)}>{x.name}</a></li>)}
      </ul>
    </nav>
  );
}
