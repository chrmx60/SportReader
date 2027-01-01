/* Steckbrief, Stationen und Saisonstatistik aus Spielerartikeln der Wikipedia. Datenlauf und App nutzen dasselbe. */
import { infobox, plain, rawBox } from './article.ts';

/** Station: Verein, Artikel (falls verlinkt), von, bis, Spiele, Tore, Leihe. Jahr „bis“ fehlt, wenn sie läuft. */
export interface Stint { c: string; a?: string; f?: number; t?: number; g?: number; s?: number; l?: 1 }
export interface Bio {
  height?: number;
  weight?: number;
  foot?: string;
  image?: string;
  place?: string;
  draft?: string[];
  youth?: Stint[];
  career?: Stint[];
  national?: Stint[];
}

const num = (s?: string) => { const m = /\d+/.exec(s ?? ''); return m ? Number(m[0]) : undefined; };
const drop = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))) as T;

/** „2009–2011“, „seit 2025“, „bis 2018“, „2012“, „2025–“ */
export function years(text: string): { f?: number; t?: number } {
  const s = plain(text.replace(/\{\{0\|[^}]*\}\}/g, '')).replace(/\s/g, '');
  const y = [...s.matchAll(/(?:19|20)\d{2}/g)].map((m) => Number(m[0]));
  if (!y.length) return {};
  if (/^(bis|[–—-])/.test(s)) return { t: y[0] };
  if (/^(seit|ab)/.test(s) || /[–—-]$/.test(s)) return { f: y[0] };
  return { f: y[0], t: y[y.length - 1] };
}
function club(text: string): { c: string; a?: string } {
  const link = /\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/.exec(text);
  return drop({ c: plain(text).replace(/\s*\((?:Leihe|Jugend|Junioren)\)$/i, ''), a: link?.[1].trim().replace(/_/g, ' ') });
}

function stations(raw = ''): Stint[] {
  const out: Stint[] = [];
  for (const block of raw.replace(/\{\{0\|?[^}]*\}\}/g, '').match(/\{\{Team-Station\s*\|(?:\[\[[^\]]*\]\]|\{\{[^}]*\}\}|[^{}])*\}\}/gi) ?? []) {
    const parts = split(block.slice(2, -2)).slice(1);
    const free = parts.filter((p) => !/^\s*\w+\s*=/.test(p));
    const stat = /(\d+)(?:\s*\((\d+)\))?/.exec(plain(free[2] ?? ''));
    const x = club(free[1] ?? '');
    if (x.c) out.push(drop({ ...x, ...years(free[0] ?? ''), g: stat ? Number(stat[1]) : undefined, s: stat?.[2] ? Number(stat[2]) : undefined, l: parts.some((p) => /^\s*leihe\s*=\s*\S/i.test(p)) || /→/.test(free[1]) ? 1 as const : undefined }));
  }
  return out;
}
/** An | trennen, aber nicht in Links und Vorlagen. */
function split(s: string): string[] {
  const out = [''];
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '[[' || two === '{{') { depth++; out[out.length - 1] += two; i++; }
    else if (two === ']]' || two === '}}') { depth--; out[out.length - 1] += two; i++; }
    else if (s[i] === '|' && !depth) out.push('');
    else out[out.length - 1] += s[i];
  }
  return out;
}

const newest = (a: Stint, b: Stint) => (b.t ? b.t : b.f ? 9999 : 0) - (a.t ? a.t : a.f ? 9999 : 0) || (b.f ?? 0) - (a.f ?? 0);

export function readBio(wiki: string): Bio {
  const raw = rawBox(wiki);
  const box = infobox(wiki);
  const height = num(box['größe']?.replace(/^(\d)[,.](\d{2}).*/, '$1$2'));
  const career: Stint[] = [];
  // Eishockey zählt die Stationen durch: Jahre1, Verein1 …
  for (let i = 1; raw[`verein${i}`]; i++) {
    for (const part of raw[`verein${i}`].split(/<br\s*\/?>/i)) {
      const x = club(part);
      if (x.c) career.push(drop({ ...x, ...years(raw[`jahre${i}`] ?? '') }));
    }
  }
  const draft: string[] = [];
  for (let i = 1; box[`draftjahr${i}`]; i++) {
    const where = [box[`runde${i}`] && `Runde ${box[`runde${i}`]}`, box[`stelle${i}`] && `Platz ${box[`stelle${i}`]}`].filter(Boolean).join(', ');
    draft.push([`${box[`draft${i}`]?.replace(/ Entry Draft/, '') ?? 'Draft'} ${box[`draftjahr${i}`]}`, where, box[`draftverein${i}`]].filter(Boolean).join(', '));
  }
  const image = (raw.bildname ?? raw.bild ?? '').replace(/\[\[(?:Datei|Bild|File):/i, '').split('|')[0].replace(/<!--[\s\S]*?-->/g, '').trim();
  return drop({
    height: height && height > 140 && height < 230 ? height : undefined,
    weight: num(box.gewicht),
    foot: box.schusshand?.toLowerCase() ?? box.fanghand?.toLowerCase(),
    image: /\.(jpe?g|png|webp)$/i.test(image) ? image : undefined,
    place: box.geburtsort?.split(',')[0],
    draft,
    youth: stations(raw.jugendvereine_tabelle).sort(newest),
    career: [...career, ...stations(raw.vereine_tabelle)].sort(newest),
    national: stations(raw.nationalmannschaft_tabelle).sort(newest),
  });
}

export interface Season { season: string; team: string; league: string; main: string[]; playoffs: string[] }
export interface SeasonTable { labels: string[]; rows: Season[] }

/** Tabelle als Raster, in dem verbundene Zellen an jeder Stelle stehen. */
function grid(table: string): { text: string; head: boolean }[][] {
  const out: { text: string; head: boolean }[][] = [];
  const open: { left: number; cell: { text: string; head: boolean } }[] = [];
  for (const row of table.split(/^\|-.*$/m)) {
    const cells: { text: string; head: boolean; rows: number; cols: number }[] = [];
    for (const line of row.split('\n')) {
      if (!/^[|!]/.test(line) || /^\|[+}]/.test(line)) continue;
      const head = line[0] === '!';
      for (const piece of split2(line.slice(1))) {
        const [first, ...rest] = split(piece);
        const attr = rest.length ? first : '';
        cells.push({ text: plain(rest.length ? rest.join('|') : first), head, rows: Number(/rowspan\s*=\s*"?(\d+)/.exec(attr)?.[1] ?? 1), cols: Number(/colspan\s*=\s*"?(\d+)/.exec(attr)?.[1] ?? 1) });
      }
    }
    if (!cells.length) continue;
    const line: { text: string; head: boolean }[] = [];
    let at = 0;
    const covered = () => { while (open[at]?.left > 0) { open[at].left--; line[at] = open[at].cell; at++; } };
    for (const c of cells) {
      covered();
      for (let n = 0; n < c.cols; n++) { line[at] = c; open[at] = { left: c.rows - 1, cell: c }; at++; }
    }
    covered();
    out.push(line);
  }
  return out;
}
function split2(s: string): string[] {
  const out = [''];
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '[[' || two === '{{') { depth++; out[out.length - 1] += two; i++; }
    else if (two === ']]' || two === '}}') { depth--; out[out.length - 1] += two; i++; }
    else if (!depth && (two === '||' || two === '!!')) { out.push(''); i++; }
    else out[out.length - 1] += s[i];
  }
  return out;
}

/** Karrierestatistik eines Eishockeyspielers, Hauptrunde und Playoffs getrennt. */
export function readSeasons(wiki: string): SeasonTable | null {
  const text = wiki.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '');
  for (const table of text.match(/^\{\|[\s\S]*?^\|\}/gm) ?? []) {
    const g = grid(table);
    const h = g.findIndex((r) => r.some((c) => c?.text === 'Saison') && r.some((c) => /^(Team|Mannschaft|Verein)$/.test(c?.text ?? '')));
    if (h < 0) continue;
    const head = g[h].map((c) => c?.text ?? '');
    const games = head.flatMap((t, i) => (/^(Sp|GP)$/.test(t) ? [i] : []));
    if (!games.length) continue;
    const width = (from: number) => { let n = from; while (n < head.length && head[n] && (n === from || !/^(Sp|GP)$/.test(head[n]))) n++; return n; };
    const col = { season: head.indexOf('Saison'), team: head.findIndex((t) => /^(Team|Mannschaft|Verein)$/.test(t)), league: head.indexOf('Liga') };
    const rows: Season[] = [];
    for (const r of g.slice(h + 1)) {
      const at = (i: number) => r[i]?.text ?? '';
      if (!/^\d{4}/.test(at(col.season))) continue;
      const take = (i?: number) => (i === undefined ? [] : Array.from({ length: width(i) - i }, (_, n) => at(i + n).replace(/^[–—-]$/, '')));
      rows.push({ season: at(col.season), team: at(col.team), league: at(col.league), main: take(games[0]), playoffs: take(games[1]) });
    }
    if (rows.length) return { labels: head.slice(games[0], width(games[0])), rows: rows.reverse() };
  }
  return null;
}
