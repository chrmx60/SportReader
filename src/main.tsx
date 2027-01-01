import './style.css';
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { useRoute } from './router';
import { refresh, start, teamOf, useStore } from './store';
import { Empty } from './ui/parts';
import { Facts } from './views/Facts';
import { Home } from './views/Home';
import { Player } from './views/Player';
import { seriesOf } from './lib/series';
import { Search } from './views/Search';
import { SportPage } from './views/sport/Sport';
import { TeamPage } from './views/Team';

function App() {
  const s = useStore();
  const route = useRoute();
  const title = route.name === 'team' ? teamOf(s, route.slug)?.name : route.name === 'sport' ? seriesOf(route.slug)?.name : null;
  useEffect(() => { document.title = title ?? 'SportReader'; }, [title]);
  if (!s.index && s.error) return <main class="page"><Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty></main>;
  if (route.name === 'team') return <TeamPage key={route.slug} route={route} />;
  if (route.name === 'sport') return <SportPage key={route.slug} route={route} />;
  if (route.name === 'search') return <Search key={route.league} league={route.league} />;
  if (route.name === 'player') return <Player key={route.id} id={route.id} />;
  if (route.name === 'facts') return <Facts key={route.id} id={route.id} />;
  return <Home />;
}

history.scrollRestoration = 'manual';
start();
render(<App />, document.getElementById('app')!);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
