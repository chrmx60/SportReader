import { back } from '../router';
import { Icon } from '../ui/icons';
import { Empty } from '../ui/parts';

/** Platzhalter für das Spielerprofil (#/spieler/<id>). Noch nirgends verlinkt. */
export function Player(_: { id: string }) {
  return (
    <main class="page">
      <header class="page-head"><button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button></header>
      <Empty title="Spieler nicht gefunden" />
    </main>
  );
}
