import { useEffect, useState } from 'preact/hooks';
import { useLoad } from '../../lib/lookup';
import type { Section } from '../../lib/article';
import { Sheet } from '../../ui/parts';

/** Erst nach einer halben Sekunde, damit schnelles Laden nicht flackert. */
export function Loading() {
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 500); return () => clearTimeout(t); }, []);
  return late ? <p class="note lookup-loading" role="status">Lädt …</p> : null;
}

export function Facts({ rows }: { rows: [string, string | undefined][] }) {
  const shown = rows.filter(([, v]) => v);
  return shown.length ? <dl class="list facts">{shown.map(([k, v]) => <div key={k} class="row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : null;
}

/** Anfang des Textes, der Rest im Sheet. */
export function Story({ title, parts, name }: { title: string; parts: Section[]; name: string }) {
  const [open, setOpen] = useState(false);
  const first = parts.flatMap((s) => s.text.split('\n')).find((p) => p.length > 60 && !/^(Dieser Abschnitt|Siehe auch|→)/.test(p));
  if (!first) return null;
  const more = parts.length > 1 || parts[0].text.length > first.length + 40 || first.length > 260;
  return (
    <section class="story">
      <h2>{title}</h2>
      <p>{first}</p>
      {more && <button type="button" class="text-button" onClick={() => setOpen(true)}>Weiterlesen</button>}
      {open && (
        <Sheet title={name} onClose={() => setOpen(false)}>
          <div class="prose">{parts.map((s, i) => <div key={i} class="prose">{i > 0 && s.title && <h2>{s.title}</h2>}{s.text.split('\n').filter((p) => p.trim()).map((p, n) => <p key={n}>{p}</p>)}</div>)}</div>
        </Sheet>
      )}
    </section>
  );
}

export function Links({ links }: { links: [string, string][] }) {
  return links.length ? <section class="lookup-links">{links.map(([label, url]) => url.startsWith('#') ? <a key={label} href={url}>{label}</a> : <a key={label} href={url} target="_blank" rel="noopener">{label}</a>)}</section> : null;
}

/** Namensnennung, die die freien Lizenzen von Bild und Text verlangen. */
export function Credit({ image, text }: { image?: string; text: boolean }) {
  const info = useLoad(image && `f:${image}`, async () => {
    const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', origin: '*', titles: `Datei:${image}`, prop: 'imageinfo', iiprop: 'extmetadata', iiextmetadatafilter: 'Artist|LicenseShortName' });
    const m = (await (await fetch(`https://commons.wikimedia.org/w/api.php?${q}`)).json()).query.pages[0].imageinfo[0].extmetadata;
    const artist = new DOMParser().parseFromString(m.Artist?.value ?? '', 'text/html').body.textContent?.trim().split('\n')[0].slice(0, 60);
    return [artist, m.LicenseShortName?.value].filter(Boolean).join(', ');
  });
  if (!image && !text) return null;
  return (
    <p class="note credit">
      {image && <a href={`https://commons.wikimedia.org/wiki/File:${encodeURIComponent(image)}`} target="_blank" rel="noopener">Foto: {info.data || 'Wikimedia Commons'}</a>}
      {text && <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener">Text: Wikipedia, CC BY-SA 4.0</a>}
    </p>
  );
}
