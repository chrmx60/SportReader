import { seriesOf } from '../lib/series';
import { leagueUrl, sportUrl, switchTab } from '../router';
import { competitionsOf, useStore } from '../store';
import { useFavorites } from './favorite';
import { Icon } from './icons';
import { Logo, Sheet } from './parts';

/** Tipp auf den Namen oben: direkt zum nächsten Favoriten oder in die Liga, ohne Umweg über die Startseite. */
export function Switch({ slug, onClose }: { slug: string; onClose: () => void }) {
  const s = useStore();
  const look = useFavorites();
  const others = s.followed.filter((x) => x !== slug).map(look).filter((f) => !!f);
  const leagues = look(slug)?.kind === 'club' ? competitionsOf(s, slug) : [];
  const go = (url: string, aside: boolean) => (e: MouseEvent) => {
    onClose();
    // Ein anderer Favorit ersetzt die Ansicht, die Liga liegt darüber.
    if (aside) { e.preventDefault(); switchTab(url); }
  };
  return (
    <Sheet title="Wechseln" fit onClose={onClose}>
      {others.length > 0 && <div class="list">{others.map((f) => <a key={f.slug} class="row" href={f.url} onClick={go(f.url, true)}>{f.picture(32)}<span class="name">{f.name}</span><Icon name="chevron" size={14} /></a>)}</div>}
      {leagues.length > 0 && <div><h3>{leagues.length > 1 ? 'Wettbewerbe' : 'Liga'}</h3><div class="list">{leagues.map((l) => { const url = seriesOf(l.key) ? sportUrl(l.key) : leagueUrl(l.key); return <a key={l.key} class="row" href={url} onClick={go(url, false)}><Logo slug={l.key} size={32} /><span class="name">{l.name}</span><Icon name="chevron" size={14} /></a>; })}</div></div>}
    </Sheet>
  );
}
