import { Icon } from '../../ui/icons';
import { seasonName, useCareer, type Period } from './data';
import type { League } from '../../lib/types';

export const SPLITS: { value: Period; label: string }[] = [{ value: 'all', label: 'Saison' }, { value: 'home', label: 'Heim' }, { value: 'away', label: 'Auswärts' }, { value: 'last10', label: 'Letzte zehn' }];

/** Laufende Saison und ihre Teile, darunter die früheren Saisons. */
export function PeriodMenu({ league, value, onChange }: { league: League; value: Period; onChange: (p: Period) => void }) {
  const years = useCareer(league)?.seasons.slice(1).map((s) => s.season) ?? [];
  const label = SPLITS.find((s) => s.value === value)?.label ?? seasonName(Number(value));
  return (
    <label class="menu">
      <span aria-hidden="true">{label}</span>
      <Icon name="updown" size={14} />
      <select aria-label="Zeitraum" value={value} onChange={(e) => onChange(e.currentTarget.value as Period)}>
        {SPLITS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        {years.length > 0 && <optgroup label="Frühere Saisons">{years.map((y) => <option key={y} value={y}>{seasonName(y)}</option>)}</optgroup>}
      </select>
    </label>
  );
}
