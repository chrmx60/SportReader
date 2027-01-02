/* Phosphor Icons, MIT-Lizenz */
import house from '@phosphor-icons/core/assets/fill/house-fill.svg?raw';
import calendar from '@phosphor-icons/core/assets/fill/calendar-blank-fill.svg?raw';
import table from '@phosphor-icons/core/assets/bold/list-numbers-bold.svg?raw';
import news from '@phosphor-icons/core/assets/fill/newspaper-fill.svg?raw';
import stats from '@phosphor-icons/core/assets/fill/chart-bar-fill.svg?raw';
import search from '@phosphor-icons/core/assets/bold/magnifying-glass-bold.svg?raw';
import plus from '@phosphor-icons/core/assets/bold/plus-bold.svg?raw';
import remove from '@phosphor-icons/core/assets/fill/minus-circle-fill.svg?raw';
import grip from '@phosphor-icons/core/assets/bold/list-bold.svg?raw';
import back from '@phosphor-icons/core/assets/bold/caret-left-bold.svg?raw';
import info from '@phosphor-icons/core/assets/regular/question.svg?raw';
import filter from '@phosphor-icons/core/assets/bold/sliders-horizontal-bold.svg?raw';
import chevron from '@phosphor-icons/core/assets/bold/caret-right-bold.svg?raw';
import check from '@phosphor-icons/core/assets/bold/check-bold.svg?raw';
import updown from '@phosphor-icons/core/assets/bold/caret-up-down-bold.svg?raw';
import ski from '@phosphor-icons/core/assets/fill/person-simple-ski-fill.svg?raw';
import bike from '@phosphor-icons/core/assets/fill/person-simple-bike-fill.svg?raw';
import target from '@phosphor-icons/core/assets/bold/target-bold.svg?raw';
import bell from '@phosphor-icons/core/assets/fill/bell-fill.svg?raw';
import play from '@phosphor-icons/core/assets/fill/play-fill.svg?raw';

/* Skispringer im Flug, im Maß der übrigen Symbole. Phosphor hat keinen. */
const jump = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none" stroke="currentColor" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"><circle cx="188" cy="62" r="24" fill="currentColor" stroke="none"/><path d="M156 88 L104 132 L84 178"/><path d="M150 96 L104 104"/><path d="M28 196 L196 152 Q216 146 226 130"/></svg>';

const set = { house, calendar, table, news, stats, search, plus, remove, grip, back, info, filter, chevron, check, updown, bell, play, ski, bike, target, jump };
export type IconName = keyof typeof set;
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <span class={`icon icon-${name}`} style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: set[name] }} />
);
