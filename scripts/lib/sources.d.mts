export interface Source { url: string; source: string; bing?: boolean; en?: boolean; video?: boolean; all?: boolean }
type Pattern = [string, string];
export interface SourceFile { sources: Source[]; rule: { strong: Pattern; weak?: Pattern; context?: Pattern; never?: Pattern; hosts: string[] } }
export function pick(sources: Source[], turn: number): number[];
