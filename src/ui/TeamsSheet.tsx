import { useState } from 'preact/hooks';
import type { Team } from '../lib/types';
import { follow, refresh, shareUrl, teamOf, useStore } from '../store';
import { Icon } from './icons';
import { Mark, Sheet } from './parts';

const MAX = 8;

export function TeamsSheet({ onClose }: { onClose: () => void }) {
  const s = useStore();
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const toggle = (slug: string) => {
    follow(s.followed.includes(slug) ? s.followed.filter((x) => x !== slug) : [...s.followed, slug]);
    setCopied(false);
    setQuery('');
    refresh();
  };
  const q = query.trim().toLowerCase();
  const match = (t: Team) => !s.followed.includes(t.slug) && (!q || [t.name, t.nick, t.short].some((n) => n?.toLowerCase().includes(q)));
  const share = async () => {
    const url = shareUrl();
    try {
      if (navigator.share) await navigator.share({ title: 'SportReader', url });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
    } catch { /* abgebrochen */ }
  };
  const row = (slug: string) => {
    const t = teamOf(s, slug)!;
    const on = s.followed.includes(slug);
    const locked = on ? s.followed.length === 1 : s.followed.length >= MAX;
    return (
      <button key={slug} type="button" class="row pick" aria-pressed={on} disabled={locked} onClick={() => toggle(slug)}>
        <Mark team={t} /><span class="name">{t.name}</span>{on && <Icon name="check" size={18} />}
      </button>
    );
  };
  return (
    <Sheet title="Meine Vereine" onClose={onClose}>
      <section>
        <div class="group">{s.followed.filter((x) => teamOf(s, x)).map(row)}</div>
        <div class="group"><button type="button" class="row action" onClick={share}>{copied ? 'Link kopiert' : 'Auswahl als Link teilen'}</button></div>
        <p class="note">Wer den Link öffnet, startet mit diesen Vereinen und kann sie danach selbst ändern.</p>
      </section>
      <input class="search" type="search" placeholder="Verein suchen" aria-label="Verein suchen" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
      {q && !s.index?.leagues.some((l) => l.teams.some((t) => match(t))) && <p class="note">Kein Verein gefunden. Es gibt Vereine aus {s.index?.leagues.map((l) => l.name).join(', ')}.</p>}
      {s.index?.leagues.map((l) => {
        const hits = l.teams.filter((t) => match(t));
        return hits.length ? <section key={l.key}><h3>{l.name}</h3><div class="group">{hits.map((t) => row(t.slug))}</div></section> : null;
      })}
      <section>
        <h3>Quellen</h3>
        <p class="note">Spieldaten: <a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB</a> (ODbL 1.0) und <a href="https://www.thesportsdb.com" target="_blank" rel="noopener">TheSportsDB</a>. Nachrichten: Bing News, kicker, sechzger.de, Presse Augsburg, YouTube. Tabellen und Statistiken rechnet die App aus den Ergebnissen. Deine Auswahl bleibt auf diesem Gerät.</p>
      </section>
    </Sheet>
  );
}
