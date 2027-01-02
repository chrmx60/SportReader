import { cells, clean } from './squads.mjs';
import { files, pages } from './wiki.mjs';

/**
 * Saisonartikel der englischen Wikipedia: Kadertabelle mit Vorverein, Vertrag und Einsätzen,
 * dazu {{Efs player}} mit Einsätzen und Toren je Wettbewerb.
 */
const CUPS = { 'Bavarian Cup': 'Toto-Pokal' };
const sum = (s) => s.split('+').reduce((n, x) => n + Number(x), 0);
const pad = (n) => n.padStart(2, '0');
const key = (s) => s.normalize('NFD').replace(/ß/g, 'ss').replace(/[^a-zA-Z]/g, '').toLowerCase();
/** Linktext und Ziel einer Zelle */
const link = (s) => { const m = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(s); return m ? { name: (m[2] ?? m[1]).trim(), title: m[1].trim() } : { name: s.replace(/\{\{[^{}]*\}\}|'{2,}/g, '').trim() }; };
/** {{birth date and age|…}}: die letzten drei Zahlen sind Jahr, Monat und Tag der Geburt. */
const birth = (s) => { const n = /\{\{birth date[^{}]*\}\}/i.exec(s)?.[0].match(/(?<=\|)\d+(?=\||\}|\s)/g)?.slice(-3); return n?.length === 3 ? `${n[0]}-${pad(n[1])}-${pad(n[2])}` : undefined; };

/** → [{ name, born, no, from: { name, title }, until, cups: [[Wettbewerb, Spiele, Tore]] }] */
export function seasonPage(text) {
  const t = clean(text);
  const list = [];
  for (const table of t.match(/^\{\|[\s\S]*?^\|\}/gm) ?? []) {
    let cols;
    for (const row of table.split(/^\|-.*$/m)) {
      const c = cells(row.replace(/^\{\|.*$/m, '').replace(/^\|\}$/m, '').trim());
      if (!cols) {
        const at = (r) => c.findIndex((x) => r.test(x));
        const found = { no: at(/^No\.?$/), name: at(/^Name$/), born: at(/^Date of birth/), from: at(/^Signed from$/), until: at(/^Contract ends$/) };
        if (Object.values(found).every((i) => i >= 0)) cols = found;
        continue;
      }
      // Nation und Position gelten oft für mehrere Zeilen und fehlen dann. Der Geburtstag zeigt, wie weit alles verrutscht ist.
      const at = c.findIndex((x) => birth(x));
      const name = link(c[cols.name] ?? '').name;
      if (at <= cols.name || !name) continue;
      const cell = (k) => c[cols[k] + at - cols.born] ?? '';
      const from = link(cell('from'));
      list.push({
        name, born: birth(c[at]), no: /^\d+/.exec(c[cols.no])?.[0], from: from.name && !/^(\d|Academy|Youth|Free agent|Unattached|–|-)/i.test(from.name) ? from : undefined,
        until: Number(/\b20\d{2}\b/.exec(cell('until'))?.[0]) || undefined, cups: [],
      });
    }
  }
  const names = /\{\{Efs start\|([^{}]*)\}\}/i.exec(t)?.[1].split('|').map((x) => x.trim()) ?? [];
  for (const [, body] of t.matchAll(/\{\{Efs player\s*\|((?:\[\[[^\]]*\]\]|[^{}])*)\}\}/gi)) {
    const named = link(/name\s*=\s*((?:\[\[[^\]]*\]\]|[^|])*)/.exec(body)?.[1] ?? '').name;
    const no = /no\s*=\s*(\d+)/.exec(body)?.[1];
    const values = body.replace(/\[\[[^\]]*\]\]/g, '').split('|').map((x) => x.trim()).filter((x) => /^\d+(\+\d+)?$/.test(x));
    // Rückennummern wechseln im Winter den Besitzer, deshalb zuerst der Name.
    const p = list.find((x) => key(x.name) === key(named)) ?? list.find((x) => no && x.no === no && key(x.name).slice(-4) === key(named).slice(-4));
    if (p) p.cups = names.map((n, i) => [CUPS[n] ?? n, sum(values[2 * i] ?? '0'), sum(values[2 * i + 1] ?? '0')]).filter(([, games]) => games);
  }
  return list;
}

/** Fotos, deren Dateiname auf „(Vorname Nachname).jpg“ endet, zu den Spielern. Ergebnis: Name → Datei */
export const portraits = (files, players) => new Map(players.flatMap((p) => {
  const file = files.find((f) => key(/\(([^()]+)\)\.(?:jpe?g|png)$/i.exec(f)?.[1] ?? '') === key(p.name));
  return file ? [[p.name, file.replace(/^File:/, '')]] : [];
}));

/** Ergänzt die Steckbriefe der Spieler eines Vereins um Vertrag, Einsätze, Foto und, wenn sie fehlen, Stationen. */
export async function fillClub(club, season, own, profiles) {
  const years = Array.from({ length: 6 }, (_, i) => season - i);
  const found = await pages(years.map(club.title), { lang: 'en' });
  const read = years.flatMap((y) => { const doc = found.get(club.title(y)); return doc ? [{ y, title: doc.title, list: seasonPage(doc.text) }] : []; });
  const now = read.find((r) => r.y === season);
  const german = await pages([...new Set((now?.list ?? []).flatMap((x) => x.from?.title ?? []))], { lang: 'en', other: 'de', text: false });
  const pics = portraits(await files(club.photos), own.filter((p) => !profiles[p.id]?.image));
  for (const p of own) {
    const x = (profiles[p.id] ??= {});
    if (pics.has(p.name)) x.image = pics.get(p.name);
    const entry = now?.list.find((e) => e.born === p.born);
    const rows = read.flatMap(({ y, list }) => (list.find((e) => e.born === p.born)?.cups ?? []).map(([cup, games, goals]) => ({ season: `${y}/${String(y + 1).slice(2)}`, team: cup, league: '', main: [String(games), String(goals)], playoffs: [] })));
    if (entry) {
      x.until = entry.until;
      if (!x.career?.length) {
        const from = entry.from && !/1860/.test(entry.from.name) && entry.from;
        const de = from && german.get(from.title)?.other;
        const since = Number(p.since) || undefined;
        // Summe der Liste darunter. Die Gesamtzahl im Artikel weicht davon manchmal ab.
        const sumOf = (i) => rows.reduce((n, r) => n + Number(r.main[i]), 0);
        x.career = [
          { c: club.name, a: club.article, f: since, ...(rows.length && { g: sumOf(0), s: sumOf(1) }) },
          ...(from ? [{ c: de?.replace(/ \(.*\)$/, '') ?? from.name, ...(de && { a: de }), t: since }] : []),
        ];
      }
    }
    if (rows.length) x.club = { name: club.name, table: { labels: ['Sp', 'T'], rows } };
    if (entry || rows.length) x.source = (now ?? read[0]).title;
    if (!Object.keys(x).length) delete profiles[p.id];
  }
  return `${read.length} Saisonartikel, ${own.filter((p) => profiles[p.id]?.club).length} von ${own.length} Spielern mit Einsätzen, ${pics.size} Fotos ergänzt`;
}
