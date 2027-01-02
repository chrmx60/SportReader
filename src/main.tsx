import './style.css';
import './ui/pull.css';
import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { useRoute } from './router';
import { refresh, start, teamOf, useStore } from './store';
import { Empty } from './ui/parts';
import { AthletePage } from './views/athlete/Athlete';
import { Facts } from './views/Facts';
import { Home } from './views/Home';
import { Player } from './views/Player';
import { watchLinks } from './lib/browser';
import { watchNotes } from './lib/push';
import { seriesOf } from './lib/series';
import { Discipline } from './views/Discipline';
import { LeaguePage } from './views/league/League';
import { Pull } from './ui/Pull';
import { SportPage } from './views/sport/Sport';
import { TeamPage } from './views/Team';

function App() {
  const s = useStore();
  const route = useRoute();
  const title = route.name === 'team' ? teamOf(s, route.slug)?.name : route.name === 'sport' ? seriesOf(route.slug)?.name : route.name === 'league' ? s.index?.leagues.find((l) => l.key === route.slug)?.name : route.name === 'athlete' ? s.athletes[route.id]?.name : null;
  useEffect(() => { document.title = title ?? 'SportReader'; }, [title]);
  if (!s.index && s.error) return <main class="page"><Empty title="Keine Verbindung"><button type="button" class="text-button" onClick={refresh}>Erneut versuchen</button></Empty></main>;
  if (route.name === 'team') return <TeamPage key={route.slug} route={route} />;
  if (route.name === 'sport') return <SportPage key={route.slug} route={route} />;
  if (route.name === 'league') return <LeaguePage key={route.slug} route={route} />;
  return (
    <>
      <Pull at={s.index?.updatedAt} />
      {route.name === 'discipline' ? <Discipline key={route.id} id={route.id} />
        : route.name === 'player' ? <Player key={route.id} id={route.id} />
        : route.name === 'athlete' ? <AthletePage key={route.id} slug={route.id} />
        : route.name === 'facts' ? <Facts key={route.id} id={route.id} />
        : <Home />}
    </>
  );
}

history.scrollRestoration = 'manual';
watchLinks();
watchNotes();
start();
render(<App />, document.getElementById('app')!);
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
