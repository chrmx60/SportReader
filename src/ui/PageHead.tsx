import { back } from '../router';
import { Icon } from './icons';

export const PageHead = ({ title }: { title: string }) => (
  <header class="page-head">
    <button type="button" class="icon-button" aria-label="Zurück" onClick={back}><Icon name="back" size={22} /></button>
    <h1>{title}</h1>
  </header>
);
