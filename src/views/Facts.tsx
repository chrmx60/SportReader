import { back } from '../router';
import { Icon } from '../ui/icons';
import { Empty } from '../ui/parts';

/** Platzhalter für Steckbrief und Kader (#/fakten/<id>). Auf true setzen, sobald die Ansicht steht, dann erscheint der Zugang im Verein. */
export const factsReady = false;

export function Facts(_: { id: string }) {
  return (
    <main class="page">
      <header class="page-head"><button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button></header>
      <Empty title="Nichts gefunden" />
    </main>
  );
}
