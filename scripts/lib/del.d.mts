import type { GameFile } from '../../src/lib/game';
export function processGame(raw: any): any;
export function toGame(raw: any, r: any, scale?: number | null): GameFile;
export function liveGoalies(x: { shots: any[]; events: any; home: number; clock: number }): any[];
