/* Phosphor Icons, MIT-Lizenz */
import house from '@phosphor-icons/core/assets/fill/house-fill.svg?raw';
import calendar from '@phosphor-icons/core/assets/fill/calendar-blank-fill.svg?raw';
import table from '@phosphor-icons/core/assets/bold/list-numbers-bold.svg?raw';
import news from '@phosphor-icons/core/assets/fill/newspaper-fill.svg?raw';
import stats from '@phosphor-icons/core/assets/fill/chart-bar-fill.svg?raw';
import search from '@phosphor-icons/core/assets/bold/magnifying-glass-bold.svg?raw';
import plus from '@phosphor-icons/core/assets/bold/plus-bold.svg?raw';
import minus from '@phosphor-icons/core/assets/bold/minus-bold.svg?raw';
import back from '@phosphor-icons/core/assets/bold/caret-left-bold.svg?raw';
import info from '@phosphor-icons/core/assets/regular/question.svg?raw';
import filter from '@phosphor-icons/core/assets/bold/sliders-horizontal-bold.svg?raw';
import chevron from '@phosphor-icons/core/assets/bold/caret-right-bold.svg?raw';
import check from '@phosphor-icons/core/assets/bold/check-bold.svg?raw';
import updown from '@phosphor-icons/core/assets/bold/caret-up-down-bold.svg?raw';
import play from '@phosphor-icons/core/assets/fill/play-fill.svg?raw';

const set = { house, calendar, table, news, stats, search, plus, minus, back, info, filter, chevron, check, updown, play };
export type IconName = keyof typeof set;
export const Icon = ({ name, size = 24 }: { name: IconName; size?: number }) => (
  <span class={`icon icon-${name}`} style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: set[name] }} />
);
