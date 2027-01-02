/** Liest aktuelle Kader aus dem Wikitext der deutschsprachigen Wikipedia. */
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
const pad = (n) => String(n).padStart(2, '0');

export const clean = (s) => s
  .replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '')
  .replace(/\{\{0+\}\}/g, '').replace(/&nbsp;/g, ' ');

export function date(s) {
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const num = /(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/.exec(s);
  if (num) return `${num[3]}-${pad(num[2])}-${pad(num[1])}`;
  const word = /(\d{1,2})\.\s*([A-Za-zä]+)\.?\s+(\d{4})/.exec(s);
  const month = word ? MONTHS.findIndex((m) => m.startsWith(word[2].toLowerCase().replace(/^jän.*/, 'jan'))) : -1;
  return month < 0 ? undefined : `${word[3]}-${pad(month + 1)}-${pad(word[1])}`;
}

const plain = (s) => s
  .replace(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '')
  .replace(/\s+/g, ' ').trim();

/** Name und Artikel aus einer Zelle: PersonZelle, Link oder einfacher Text. */
function person(cell) {
  const z = /\{\{Person(?:Zelle)?\s*\|([^{}]*)\}\}/i.exec(cell);
  if (z) {
    const parts = z[1].split('|').map((p) => p.trim());
    const free = parts.filter((p) => !/^\w+\s*=/.test(p));
    const opt = Object.fromEntries(parts.filter((p) => /^\w+\s*=/.test(p)).map((p) => [p.split('=')[0].trim(), p.slice(p.indexOf('=') + 1).trim()]));
    const name = free.slice(0, 2).filter(Boolean).join(' ');
    return { name, article: opt.nl ? undefined : opt.a || (opt.k ? `${name} (${opt.k})` : name) };
  }
  const l = /\[\[(?!Datei:|File:|Bild:)([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/.exec(cell);
  if (l) return { name: plain(l[2] ?? l[1]).replace(/ \(.*\)$/, ''), article: l[1].trim() };
  return { name: plain(cell).replace(/\s*\((?:C|K|Kapitän)\)$/i, '') };
}

const POS = [[/^(tor|tw)/i, 'G'], [/^(abwehr|verteidig|defensive|av|iv|ab)/i, 'D'], [/^(mittelfeld|mf)/i, 'M'], [/^(angriff|sturm|stürmer|offensive|an|st)/i, 'F']];
const position = (s) => POS.find(([r]) => r.test(s))?.[1];

/** Zellen einer Tabellenzeile. Attribute wie style="…"| fallen weg, Vorlagen und Links bleiben ganz. */
export function cells(row) {
  const out = [];
  for (const line of row.split('\n')) {
    if (!/^[|!]/.test(line)) { if (out.length) out[out.length - 1] += `\n${line}`; continue; }
    let depth = 0;
    let cur = '';
    const body = line.slice(1);
    for (let i = 0; i < body.length; i++) {
      const two = body.slice(i, i + 2);
      if (two === '{{' || two === '[[') { depth++; cur += two; i++; } else if (two === '}}' || two === ']]') { depth--; cur += two; i++; } else if (!depth && (two === '||' || two === '!!')) { out.push(cur); cur = ''; i++; } else cur += body[i];
    }
    out.push(cur);
  }
  return out.map((c) => c.replace(/^\s*(?:[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s|"']+)\s*)+\|(?!\|)/, '').trim());
}

/** Kadertabelle eines Vereinsartikels. `second` sucht im Abschnitt der zweiten Mannschaft. */
export function squadTable(text, { second = false } = {}) {
  let t = clean(text).replace(/\{\{FN\|[^{}]*\}\}/g, '').replace(/\{\{nowrap\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi, '$1');
  const two = t.search(/^=+[^=\n]*(Zweite Mannschaft|Die Bayern-Amateure|\bII\b)[^=\n]*=+\s*$/m);
  if (second) { if (two < 0) return []; t = t.slice(two); } else if (two > 0 && /\{\|/.test(t.slice(0, two)) && /^=+[^=\n]*Kader/m.test(t.slice(0, two))) t = t.slice(0, two);
  const list = playerTemplates(t);
  if (list.length >= 14) return list;
  const split = columns(t);
  if (split.length >= 14) return split;
  for (const table of t.match(/^[:*]*\{\|[\s\S]*?^\|\}/gm) ?? []) {
    const players = readTable(table);
    if (players.length >= 14) return players;
  }
  return [];
}

/** Vor allem bei ausländischen Vereinen: eine Vorlage {{Fs player|no=…|nat=…|pos=…|name=…}} je Spieler. */
function playerTemplates(t) {
  const start = t.search(/\{\{(?:Fs|Football squad) start/i);
  if (start < 0) return [];
  const end = t.slice(start).search(/\{\{(?:Fs|Football squad) end/i);
  const block = t.slice(start, end < 0 ? undefined : start + end);
  return block.split(/\{\{(?:Fs|Football squad) player/i).slice(1).map((x) => {
    const f = (k) => new RegExp(`\\|\\s*${k}\\s*=\\s*((?:\\[\\[[^\\]]*\\]\\]|\\{\\{[^{}]*\\}\\}|[^|{}])*)`, 'i').exec(x)?.[1].trim() ?? '';
    return tidy({
      ...person(f('name')), pos: { GK: 'G', DF: 'D', MF: 'M', FW: 'F' }[f('pos').toUpperCase()],
      no: /\d+/.exec(plain(f('no')))?.[0], nation: /^[A-Z]{3}$/.test(f('nat')) ? f('nat') : undefined,
    });
  }).filter((p) => p.name?.length > 2);
}

/** Ältere Form: je Mannschaftsteil eine Spalte mit einer eigenen kleinen Tabelle darin. */
function columns(t) {
  const head = /^!.*\bTor\b[\s\S]{0,400}?^(?:!.*)?\bAngriff\b.*$|^!.*\bTor\s*\n!.*Abwehr\s*\n!.*Mittelfeld\s*\n!.*Angriff.*$|^!\s*Tor\s*!!\s*Abwehr\s*!!\s*Mittelfeld\s*!!\s*Angriff.*$/m.exec(t);
  if (!head) return [];
  const inner = [...t.slice(head.index + head[0].length).matchAll(/^\{\|[\s\S]*?^\|\}/gm)].slice(0, 4);
  return inner.flatMap(([table], i) => table.replace(/^\{\|.*$/m, '').split(/^\|-.*$/m).map((r) => cells(r.trim())).filter((c) => c.length > 1 && !c.some((x) => /^'*(Spieler|Name)'*$/.test(x))).map((c) => {
    // Bei den Frauen stehen Rückennummer und manchmal die Nation vor dem Namen.
    const no = /^\d+$/.exec(plain(c[0]))?.[0];
    const p = person((c.find((x) => /\p{L}{2}/u.test(plain(x))) ?? '').replace(/^\|/, ''));
    return tidy({ ...p, pos: ['G', 'D', 'M', 'F'][i], no, born: date(c.at(-1)), nation: /\{\{([A-Z]{3})\b/.exec(c.join(' '))?.[1] });
  })).filter((p) => p.name?.length > 2);
}

function readTable(table) {
  let cols = null;
  let pos;
  const players = [];
  for (const row of table.split(/^\|-.*$/m)) {
    const c = cells(row.replace(/^[:*]*\{\|.*$/m, '').replace(/^\|\}$/m, '').replace(/^\|\+.*$/m, '').trim());
    if (!c.length) continue;
    const words = c.map(plain);
    if (!cols) {
      const find = (r) => { const i = words.findIndex((w) => r.test(w)); return i < 0 ? undefined : i; };
      const name = find(/^(Spieler|Name)/i);
      const born = find(/^(Geburts|geb|Geb\.|Alter|Jahrgang)/i);
      const no = find(/^(Nr|#|Nummer|Rückennummer|RN)/i);
      const nation = find(/^Nat/i);
      if (name === undefined || (born === undefined && (no === undefined || nation === undefined))) continue;
      cols = { name, born, no, nation, since: find(/seit|Zugang|Im Verein|Im Team/i), from: find(/letzter|vorheriger|früherer|bisheriger/i), pos: find(/^Pos/i), size: words.length };
      continue;
    }
    if (words.filter(Boolean).length === 1 && c.length < 3) { pos = position(words.find(Boolean)) ?? pos; continue; }
    // Positionsspalte über mehrere Zeilen: In der ersten Zeile steht sie, danach fehlt sie.
    if (cols.pos !== undefined && c.length === cols.size - 1) c.splice(cols.pos, 0, '');
    const at = (k) => (cols[k] === undefined ? '' : c[cols[k]] ?? '');
    if (cols.pos !== undefined) pos = position(plain(at('pos'))) ?? pos;
    const p = person(at('name'));
    if (!p.name || p.name.length < 3 || p.name.length > 45 || /trainer/i.test(pos ?? '')) continue;
    players.push(tidy({
      name: p.name, article: p.article, pos, no: /\d+/.exec(plain(at('no')))?.[0], born: date(at('born')),
      nation: [...at('nation').matchAll(/\{\{([A-Z]{3})\b/g)].map((m) => m[1])[0], since: /\b(?:19|20)\d{2}\b/.exec(at('since'))?.[0], from: plain(at('from')) || undefined,
    }));
  }
  return players;
}

/** Kadervorlage im Eishockey, ein Eishockeykader/Spieler-Block je Spieler. */
export function hockeyTemplate(text) {
  return clean(text).split(/\{\{Eishockeykader\/Spieler/).slice(1).map((block) => {
    // Manche Vorlagen schreiben alles in eine Zeile, der Wert endet dann beim nächsten Feld.
    const f = (k) => new RegExp(`\\|\\s*${k}\\s*=[ \\t]*((?:\\[\\[[^\\]]*\\]\\]|\\{\\{[^{}]*\\}\\}|[^|{}\\n])*)`).exec(block)?.[1].trim() || undefined;
    const name = [f('Vorname'), f('Nachname')].filter(Boolean).join(' ');
    const pos = f('Position') ?? '';
    return tidy({ name, article: f('Link') ?? name, pos: /^G/.test(pos) ? 'G' : /^D/.test(pos) ? 'D' : 'F', no: /\d+/.exec(f('Nummer') ?? '')?.[0], born: date(f('Geburtsdatum') ?? ''), nation: /^[A-Z]{3}$/.test(f('Ländercode') ?? '') ? f('Ländercode') : undefined, since: /\d{4}/.exec(f('Seit') ?? '')?.[0], place: plain(f('Geburtsort') ?? '') || undefined });
  }).filter((p) => p.name);
}

const COURT = { Guards: 'Guard', Forwards: 'Forward', Centers: 'Center', Center: 'Center' };
/**
 * Basketball: {{BB Roster/Titel|saison=…}}, danach je Spieler ein {{BB Roster/Spieler|nr=…|nat=…|name=…}}.
 * Viele Artikel zeigen noch den Kader einer früheren Saison. Der bleibt weg, ebenso der der Frauen.
 */
export function basketballRoster(text, season) {
  const t = clean(text);
  const now = new RegExp(`${season}/(${season + 1}|${String(season + 1).slice(2)})\\b`);
  for (const hit of t.matchAll(/\{\{BB Roster\/Titel/g)) {
    const end = t.slice(hit.index + 5).search(/\{\{BB Roster\/(?:Titel|Ende)/);
    const block = t.slice(hit.index, end < 0 ? undefined : hit.index + 5 + end);
    const [head] = block.split(/\{\{BB Roster\/(?!Titel)/);
    const above = t.slice(0, hit.index).trimEnd().split('\n').pop();
    if (/Damen|Frauen/i.test(head) || !(now.test(head) || (/^=/.test(above) && now.test(above)))) continue;
    let pos;
    const list = [];
    for (const part of block.split(/\{\{BB Roster\//).slice(1)) {
      const kind = /^\w+/.exec(part)?.[0];
      if (COURT[kind]) pos = COURT[kind];
      if (kind !== 'Spieler') continue;
      const f = (k) => new RegExp(`\\|\\s*${k}\\s*=\\s*((?:\\[\\[[^\\]]*\\]\\]|\\{\\{[^{}]*\\}\\}|[^|{}])*)`).exec(part)?.[1].trim() ?? '';
      const nation = { GER: 'DEU', SUI: 'CHE', DEN: 'DNK', CRO: 'HRV', SLO: 'SVN', GRE: 'GRC', LAT: 'LVA', BUL: 'BGR', POR: 'PRT', NED: 'NLD', NGR: 'NGA' }[f('nat')] ?? f('nat');
      const p = person(f('name'));
      if (p.name) list.push(tidy({ ...p, pos, no: /\d+/.exec(plain(f('nr')))?.[0], born: date(f('geburt')), nation: /^[A-Z]{3}$/.test(nation) ? nation : undefined }));
    }
    if (list.length >= 8) return list;
  }
  return [];
}

/** Notlösung: Navigationsleiste, die nur Namen enthält. */
export function nameTemplate(text) {
  const body = clean(text).split('|INHALT=')[1]?.split(/Cheftrainer|Trainer:|<noinclude>/)[0] ?? '';
  return [...body.matchAll(/\{\{nowrap\|((?:\[\[[^\]]+\]\]|[^{}|&])+)/gi)].map((m) => tidy(person(m[1]))).filter((p) => p.name.length > 2);
}

const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** Letzter bekannter Kader. Spieler, die inzwischen woanders stehen, fallen weg. Bleibt kaum jemand übrig, war er falsch. */
export function lastSquad(players, team, squads) {
  const taken = new Set(squads.map((p) => p.name));
  const all = (players ?? []).filter((p) => p.team === team);
  const left = all.filter((p) => !taken.has(p.name));
  return left.length * 2 < all.length ? [] : left;
}
