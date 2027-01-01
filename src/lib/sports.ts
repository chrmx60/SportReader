import type { Sport } from './types';

/* Wird vom Datenlauf und von der App benutzt. */
export const SPORT_NAMES: Record<Sport, string> = { football: 'Fußball', hockey: 'Eishockey', handball: 'Handball', darts: 'Darts' };
/** Übliche Dauer eines Spiels mit Pausen, für den Kalender */
export const MINUTES: Record<Sport, number> = { football: 110, hockey: 150, handball: 100, darts: 75 };
