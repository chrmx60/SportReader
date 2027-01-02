import type { NewsItem } from '../../src/lib/types';
type Raw = NewsItem & { text?: string };
export interface Rule { strong: RegExp; weak?: RegExp; context?: RegExp; never?: RegExp; hosts?: string[] }
export function fromBing(iso: string, now?: number): string;
export function parseRss(body: string, source: string): Raw[];
export function parseYouTube(body: string, source: string): Raw[];
export function relevant(item: Raw, rule: Rule): boolean;
export function merge(old: NewsItem[], fresh: Raw[], options?: { now?: number; days?: number; max?: number }): NewsItem[];
