import { render } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { leagueOf, refresh, start, useStore } from './store';
import { ago } from './lib/format';
import { Icon, type IconName } from './ui/icons';
import { Empty, TeamSwitch } from './ui/parts';
import { TeamsSheet } from './ui/TeamsSheet';
import { Overview } from './views/Overview';
import { Matches } from './views/Matches';
import { Table } from './views/Table';
import { News } from './views/News';
import { Stats } from './views/Stats';
import './style.css';

const TABS: { id: string; label: string; icon: IconName; view: () => any; perTeam?: boolean }[] = [
  { id: 'uebersicht', label: 'Übersicht', icon: 'house', view: Overview },
  { id: 'spiele', label: 'Spiele', icon: 'calendar', view: Matches, perTeam: true },
  { id: 'tabelle', label: 'Tabelle', icon: 'table', view: Table, perTeam: true },
  { id: 'news', label: 'News', icon: 'news', view: News },
  { id: 'statistik', label: 'Statistik', icon: 'stats', view: Stats, perTeam: true },
];
const current = () => TABS.find((t) => t.id === location.hash.slice(1)) ?? TABS[0];
const scroll = new Map<string, number>();

function App() {
  const s = useStore();
  const [tab, setTab] = useState(current);
  const [picker, setPicker] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const shown = useRef(tab.id);

  useEffect(() => {
    const on = () => setTab(current());
    const keep = () => scroll.set(shown.current, scrollY);
    addEventListener('hashchange', on);
    addEventListener('scroll', keep, { passive: true });
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), { rootMargin: '-52px 0px 0px 0px' });
    io.observe(title.current!);
    return () => { removeEventListener('hashchange', on); removeEventListener('scroll', keep); io.disconnect(); };
  }, []);
  useLayoutEffect(() => {
    shown.current = tab.id;
    document.title = `${tab.label} – SportReader`;
    scrollTo(0, scroll.get(tab.id) ?? 0);
  }, [tab]);

  const ready = s.index && (tab.perTeam ? leagueOf(s, s.active) : s.followed.some((x) => leagueOf(s, x)));
  const View = tab.view;
  return (
    <>
      <header class={`bar${collapsed ? ' collapsed' : ''}`}>
        <div class="bar-inner">
          <span class="inline-title" aria-hidden="true">{tab.label}</span>
          <button type="button" class="icon-button" aria-label="Meine Vereine" onClick={() => setPicker(true)}><Icon name="teams" size={26} /></button>
        </div>
      </header>
      <main class={`view-${tab.id}`}>
        <h1 ref={title}>{tab.label}</h1>
        {ready ? (
          <>
            {tab.perTeam && <TeamSwitch />}
            <View key={tab.id} />
            <p class="updated">{s.error ? 'Keine Verbindung. ' : ''}Stand: {ago(s.index!.updatedAt)}</p>
          </>
        ) : s.error ? (
          <Empty title="Daten nicht erreichbar">
            Prüfe deine Internetverbindung. <button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button>
          </Empty>
        ) : <p class="loading" role="status">Wird geladen</p>}
      </main>
      <nav class="tabs" aria-label="Bereiche">
        {TABS.map((t) => (
          <a key={t.id} href={`#${t.id}`} aria-current={t.id === tab.id ? 'page' : undefined}
            onClick={(e) => { if (t.id === tab.id) { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); } }}>
            <Icon name={t.icon} size={24} /><span>{t.label}</span>
          </a>
        ))}
      </nav>
      {picker && <TeamsSheet onClose={() => setPicker(false)} />}
    </>
  );
}

history.scrollRestoration = 'manual';
start();
render(<App />, document.getElementById('app')!);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
