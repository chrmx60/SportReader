/* Steckbrief und Abschnitte aus Wikipedia-Artikeln lesen. */

export const plain = (s: string) => s
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<small>[\s\S]*?<\/small>/g, '')
  .replace(/<br\s*\/?>/gi, '\n').replace(/\{\{(?:nowrap|nobr)\|([^{}]*)\}\}/gi, '$1').replace(/\{\{[^{}]*\}\}/g, '')
  .replace(/\[\[(?:Datei|File|Bild):[^\]]*\]\]/gi, '').replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1').replace(/\[https?:\S+\s?([^\]]*)\]/g, '$1')
  .replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/&shy;/g, '').replace(/[ \t]+/g, ' ').trim();

/** Felder der ersten Infobox. Vorlagen und Links in den Werten dürfen selbst | enthalten. */
export function rawBox(wiki: string): Record<string, string> {
  wiki = wiki.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '');
  const start = wiki.search(/\{\{Infobox/i);
  if (start < 0) return {};
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = start; i < wiki.length; i++) {
    const two = wiki.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; }
    else if (two === '}}' || two === ']]') { depth--; cur += two; i++; if (!depth) break; }
    else if (wiki[i] === '|' && depth === 1) { parts.push(cur); cur = ''; }
    else cur += wiki[i];
  }
  parts.push(cur.replace(/\}\}$/, ''));
  const out: Record<string, string> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    if (eq > 0 && p.slice(eq + 1).trim()) out[p.slice(0, eq).replace(/<!--[\s\S]*?-->/g, '').trim().toLowerCase()] = p.slice(eq + 1).trim();
  }
  return out;
}
/** Dasselbe als lesbarer Text. */
export const infobox = (wiki: string): Record<string, string> =>
  Object.fromEntries(Object.entries(rawBox(wiki)).map(([k, v]) => [k, plain(v)]).filter(([, v]) => v && !/^[–-]$/.test(v)));

const FACTS: [string, RegExp][] = [
  ['Gegründet', /^(gründung_verein|gegründet|gründung|gründungsdatum|gründungsjahr|erstaustragung)$/],
  ['Ort', /^(sitz_verein|ort|sitz|standort|stadt)$/],
  ['Stadion', /^(stadion|spielstätte|halle|arena|spielort)$/],
  ['Plätze', /^(plätze|kapazität)$/],
  ['Trainer', /^(trainer|cheftrainer|chef-trainer)$/],
  ['Mitglieder', /^mitglieder$/],
  ['Liga', /^(liga|spielklasse)$/],
  ['Mannschaften', /^(mannschaften|teams|teilnehmer|anzahl mannschaften|vereine)$/],
  ['Titelträger', /^(titelträger|meister|aktueller meister|sieger|titelverteidiger|amtierender meister)$/],
  ['Rekordmeister', /^(rekordmeister|rekordsieger|rekordtitelträger)$/],
];
export function facts(wiki: string): [string, string][] {
  const box = infobox(wiki);
  return FACTS.flatMap(([label, r]) => {
    const key = Object.keys(box).find((k) => r.test(k));
    const value = key && box[key].split('\n').map((x) => x.trim()).filter(Boolean).join(label === 'Stadion' ? ' ' : ', ').replace(/\s*\((?:Stand|Saison)[^)]*\)/g, '');
    return value && value.length < 120 ? [[label, value] as [string, string]] : [];
  });
}

export interface Section { title: string; level: number; text: string }
export function sections(text: string): Section[] {
  const out: Section[] = [{ title: '', level: 1, text: '' }];
  for (const line of text.split('\n')) {
    const h = /^(={2,6})\s*(.+?)\s*\1\s*$/.exec(line);
    if (h) out.push({ title: h[2], level: h[1].length, text: '' });
    else out[out.length - 1].text += `${line}\n`;
  }
  return out.map((s) => ({ ...s, text: s.text.trim() }));
}
/** Abschnitt samt Unterabschnitten, deren Überschriften erhalten bleiben. */
export function section(all: Section[], name: RegExp): Section[] {
  const at = all.findIndex((s) => name.test(s.title));
  if (at < 0) return [];
  const end = all.findIndex((s, i) => i > at && s.level <= all[at].level);
  return all.slice(at, end < 0 ? undefined : end).filter((s) => s.text);
}

/** Erfolge als Zeilen. Aus dem Quelltext, weil der reine Text Aufzählungen nicht sicher erhält. */
export function honours(wiki: string): string[] {
  const lines = wiki.replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>|<!--[\s\S]*?-->/g, '').split('\n');
  const level = (l: string) => /^(={2,6})[^=].*\1\s*$/.exec(l)?.[1].length ?? 0;
  const at = lines.findIndex((l) => level(l) && /(Erfolge|Titel|Auszeichnungen)/.test(l) && !/Jugend|Junior|Spieler/.test(l));
  if (at < 0) return [];
  const out: string[] = [];
  for (let i = at + 1; i < lines.length; i++) {
    const l = level(lines[i]);
    if (l && l <= level(lines[at])) break;
    if (/^\*(?!\*)/.test(lines[i])) { const t = plain(lines[i].slice(1)); if (t.length > 4 && t.length < 160) out.push(t); }
  }
  return out;
}
