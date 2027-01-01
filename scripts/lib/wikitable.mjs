/**
 * Tabellen aus Wikitext lesen, etwa Kalender und Gesamtwertungen der Weltcups.
 * Zellen über mehrere Zeilen oder Spalten stehen danach in jeder betroffenen Zelle.
 */
const START = /^[:*]*\{\|/;

/** Alle Tabellen eines Artikels mit der Überschrift, unter der sie stehen (`path`: samt den übergeordneten). Eingebettete Tabellen kommen einzeln. */
export function tables(text) {
  const out = [], open = [];
  let heading = '', path = [];
  for (const line of text.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '').split('\n')) {
    const h = /^(=+)\s*(.*?)\s*\1\s*$/.exec(line);
    if (h && !open.length) { heading = plain(h[2]); path = [...path.filter((p) => p.level < h[1].length), { level: h[1].length, heading }]; }
    if (START.test(line)) { open.push({ heading, path: path.map((p) => p.heading), lines: [] }); continue; }
    if (!open.length) continue;
    if (/^\s*\|\}/.test(line)) { const t = open.pop(); out.push({ heading: t.heading, path: t.path, caption: t.caption, rows: grid(t.lines) }); continue; }
    const cap = /^\s*\|\+(.*)/.exec(line);
    if (cap) open.at(-1).caption = plain(cap[1]); else open.at(-1).lines.push(line);
  }
  return out;
}

/** Trennt am Zeichen, aber nicht innerhalb von [[…]] oder {{…}}. */
export function cut(s, by) {
  const out = [''];
  for (let i = 0, deep = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '[[' || two === '{{') { deep++; out[out.length - 1] += two; i++; } else if (deep && (two === ']]' || two === '}}')) { deep--; out[out.length - 1] += two; i++; } else if (!deep && s.startsWith(by, i)) { out.push(''); i += by.length - 1; } else out[out.length - 1] += s[i];
  }
  return out;
}

function grid(lines) {
  const rows = [[]];
  for (const line of lines) {
    const t = line.trimStart();
    if (t.startsWith('|-')) { if (rows.at(-1).length) rows.push([]); continue; }
    if (t[0] !== '|' && t[0] !== '!') { const c = rows.at(-1).at(-1); if (c) c.raw += `\n${line}`; continue; }
    const parts = cut(t.slice(1), '||').flatMap((p) => (t[0] === '!' ? cut(p, '!!') : [p]));
    for (const p of parts) {
      const [first, ...rest] = cut(p, '|');
      const attr = rest.length ? first : '';
      rows.at(-1).push({ raw: rest.length ? rest.join('|') : first, head: t[0] === '!', down: +(/rowspan\s*=\s*"?(\d+)/.exec(attr)?.[1] ?? 1), wide: +(/colspan\s*=\s*"?(\d+)/.exec(attr)?.[1] ?? 1) });
    }
  }
  const out = rows.filter((r) => r.length).map(() => []);
  rows.filter((r) => r.length).forEach((cells, y) => {
    let x = 0;
    for (const { raw, head, down, wide } of cells) {
      while (out[y][x]) x++;
      const cell = { raw: raw.trim(), text: plain(raw), head };
      for (let dy = 0; dy < down && y + dy < out.length; dy++) for (let dx = 0; dx < wide; dx++) out[y + dy][x + dx] = cell;
      x += wide;
    }
  });
  return out;
}

/** Alle Vorlagen, deren Name zu `name` passt, mit Parametern und den Überschriften, unter denen sie stehen. */
export function templates(source, name) {
  const text = source.replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, '');
  const out = [], path = [];
  const marks = /^(=+)[ \t]*(.*?)[ \t]*\1[ \t]*$|\{\{/gm;
  for (let m; (m = marks.exec(text));) {
    if (m[1]) { path.length = m[1].length; path[m[1].length] = plain(m[2]); continue; }
    let deep = 0, end = m.index;
    for (; end < text.length; end++) {
      const two = text.slice(end, end + 2);
      if (two === '{{') { deep++; end++; } else if (two === '}}') { deep--; end++; if (!deep) break; }
    }
    const [title, ...args] = cut(text.slice(m.index + 2, end - 1), '|');
    if (!name.test(title.trim())) continue;
    const params = {};
    for (const a of args) { const at = a.indexOf('='); if (at > 0) params[a.slice(0, at).trim()] = a.slice(at + 1).trim(); }
    out.push({ name: title.trim(), params, path: path.filter(Boolean) });
    marks.lastIndex = end + 1;
  }
  return out;
}

/** Lesbarer Text: {{AUT|Ziel=Stephan Embacher}} wird zum Namen, [[Artikel|Text]] zum Text. */
export function plain(s) {
  let t = s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ');
  for (let i = 0; i < 4; i++) t = t.replace(/\{\{([^{}]*)\}\}/g, (_, x) => {
    const [name, ...args] = x.split(/\|(?![^[]*\]\])/).map((p) => p.trim());
    if (!/^([A-Z]{3}(-\d+)?|NIX2|CN-HK|nowrap|0|nobr|FlagIOC.*)$/i.test(name) || name === '0') return '';
    return args.find((a) => /^(Ziel|1|Text)\s*=/.test(a))?.replace(/^[^=]*=\s*/, '') ?? args.findLast((a) => a && !a.includes('=') && !/^#?$/.test(a)) ?? '';
  });
  return t.replace(/\[\[(?:Datei|File|Bild):[^\]]*\]\]/gi, '').replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
}
/** Länderkürzel der Flaggenvorlage in einer Zelle */
export const nation = (raw) => /\{\{(?:flagicon\|)?([A-Z]{3})(?:-\d+)?[|}]/.exec(raw)?.[1];
