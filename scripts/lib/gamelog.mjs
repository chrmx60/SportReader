/**
 * Spiele aus den Saisonartikeln der NHL-Teams in der englischen Wikipedia.
 * TheSportsDB nennt höchstens 50 Spiele je Woche, in vollen Wochen fehlen dort die letzten. Jedes Spiel steht in den
 * Artikeln beider Teams, meist als Zeile: Nummer || December 12 || Gast || 3–4 || Heim || OT || …
 */
import { KNOCKOUT } from './sportsdb.mjs';
import { pages } from './wiki.mjs';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const plain = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, '').trim();

/** teams: volle Namen aller Teams der Liga */
export function readLog(text, own, season, teams) {
  const who = (cell) => {
    const linked = /\[\[\d{4}–\d{2} ([^\]|]+) season/.exec(cell)?.[1];
    if (linked) return teams.includes(linked) ? linked : null;
    const name = plain(cell);
    if (name && own.startsWith(name)) return own;
    const hits = name ? teams.filter((t) => t.startsWith(name)) : [];
    return hits.length === 1 ? hits[0] : null;
  };
  const out = [];
  for (const m of text.matchAll(/^\|\s*(\d+)\s*\|\|\s*([A-Z][a-z]+) (\d+)\s*\|\|([^\n]*)/gm)) {
    const month = MONTHS.indexOf(m[2]);
    const [guest, score, home, extra] = m[4].split('||').map((c) => c.trim());
    if (month < 0 || home === undefined) continue;
    const pair = { away: who(guest), home: who(home) };
    if (!pair.away || !pair.home || pair.away === pair.home || ![pair.away, pair.home].includes(own)) continue;
    const result = /^(\d+)\s*[–-]\s*(\d+)$/.exec(plain(score));
    const date = new Date(Date.UTC(month >= 7 ? season : season + 1, month, Number(m[3]))).toISOString().slice(0, 10);
    out.push({ ...pair, date, as: result ? Number(result[1]) : null, hs: result ? Number(result[2]) : null, decided: result ? ({ OT: 'OT', SO: 'SO' }[plain(extra ?? '')] ?? null) : null });
  }
  return out;
}

const DAY = 864e5;
/** Spieltag in Nordamerika. Zwei Teams treffen sich auch an aufeinanderfolgenden Tagen, deshalb zählt genau dieser Tag. */
const localDay = (m) => new Date(Date.parse(m.utc) - 5 * 36e5).toISOString().slice(0, 10);
export const covered = (m, matches) => matches.some((x) => x.home === m.home && x.away === m.away && localDay(x) === localDay(m));

/** Spiele, die in der Liste fehlen. Die Uhrzeit ist nicht bekannt, Ortszeit am Abend ist in Europa der nächste Morgen. */
export function missing(log, matches, now = Date.now()) {
  // Testspiele und Playoffs stehen in denselben Artikeln, sie liegen vor und nach der Hauptrunde.
  const times = matches.filter((m) => !KNOCKOUT[m.round]).map((m) => Date.parse(m.utc));
  const [first, last] = [Math.min(...times), Math.max(...times)].map((t) => new Date(t - DAY / 2).toISOString().slice(0, 10));
  const out = new Map();
  for (const g of log) {
    if (g.date < first || g.date > last) continue;
    const utc = Date.parse(`${g.date}T00:00:00Z`) + DAY;
    const done = g.hs != null;
    const m = {
      id: `w${g.date}-${g.away}-${g.home}`, round: null, roundName: null, utc: new Date(utc).toISOString(), home: g.home, away: g.away, goals: [], venue: null,
      status: done ? 'final' : utc + DAY < now ? 'postponed' : 'scheduled', hs: g.hs, as: g.as, decided: g.decided, tentative: done ? undefined : true,
    };
    if (!covered(m, matches) && out.get(m.id)?.status !== 'final') out.set(m.id, m);
  }
  return [...out.values()];
}

/** Lädt die Artikel aller Teams, ein Abruf für alle zusammen. names: volle Namen */
export async function gameLogs(names, season) {
  const title = (n) => `${season}–${String(season + 1).slice(2)} ${n} season`;
  const docs = await pages(names.map(title), { lang: 'en' });
  return names.flatMap((n) => readLog(docs.get(title(n))?.text ?? '', n, season, names));
}
