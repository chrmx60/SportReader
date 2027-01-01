/** Turnierbäume im Tennis aus den Turnierplan-Vorlagen der deutschen Wikipedia, als Runden mit Begegnungen. */
import { countryOf } from './country.mjs';
import { nation, templates } from './wikitable.mjs';

/** „Daniil Sergejewitsch Medwedew“ heißt überall sonst Daniil Medwedew, „Tommy Paul (Tennisspieler)“ ohne Zusatz. */
export const person = (title) => title.replace(/\s*\([^)]*\)$/, '').replace(/^(\S+) \S+(?:witsch|owna|ewna|itschna) (?=\S)/, '$1 ').trim();
/** Flaggenvorlage oder Link → { name, flag, short }. Spieler aus Russland und Belarus starten ohne Flagge. */
export function player(raw) {
  const clean = raw.replace(/'{2,}/g, '').replace(/<sup>.*?<\/sup>|<small>.*?<\/small>/g, '');
  const args = /\{\{(?:[A-Z]{3}(?:-\d+)?|NIX2|CN-HK)((?:\|[^{}|]*)+)\}\}/.exec(clean)?.[1].split('|').map((s) => s.trim()).filter((s) => s && s !== '#')
    ?? /\[\[([^\]]*)\]\]/.exec(clean)?.[1].split('|');
  if (!args?.length) return null;
  const name = person(args[0].replace(/^[^=]*=\s*/, ''));
  if (!name || /^Freilos$/i.test(name)) return null;
  const code = nation(clean);
  const label = args.length > 1 && /^(?:\p{Lu}\p{Ll}?h?\.[ -]?)+/u.test(args.at(-1)) ? args.at(-1).replace(/^(?:\p{Lu}\p{Ll}?h?\.[ -]?)+/u, '').trim() : undefined;
  return { name, flag: code ? countryOf(code)?.flag : undefined, short: label || undefined };
}

const ROUNDS = ['Finale', 'Halbfinale', 'Viertelfinale', 'Achtelfinale'];
export const roundName = (left, all) => ROUNDS[left] ?? `${all - left}. Runde`;

/** Eine Vorlage → Runden, jede mit ihren Begegnungen von oben nach unten. Leere Plätze bleiben leer. */
function plan({ name, params }) {
  const size = Number(/^Turnierplan(\d+)/.exec(name)[1]);
  const get = (r, what, i) => params[`RD${r}-${what}${String(i).padStart(2, '0')}`] ?? params[`RD${r}-${what}${i}`] ?? '';
  const got = (r, i, k) => params[`RD${r}-score${String(i).padStart(2, '0')}-${k}`] ?? params[`RD${r}-score${i}-${k}`] ?? '';
  const rounds = [];
  for (let r = 1, n = size; n >= 2; r++, n /= 2) {
    rounds.push(Array.from({ length: n / 2 }, (_, m) => {
      const at = [2 * m + 1, 2 * m + 2];
      const who = at.map((i) => get(r, 'team', i));
      const p = who.map(player);
      const sets = [];
      let note;
      for (let k = 1; k <= 5; k++) {
        const cells = at.map((i) => got(r, i, k).replace(/'{2,}/g, ''));
        const games = cells.map((c) => /^\s*\[?(\d+)/.exec(c.replace(/\{\{0\}\}|&nbsp;/g, ''))?.[1]);
        if (cells.some((c) => /^\W*(r|a)\b/i.test(c) || /aufg/i.test(c))) note = 'Aufgabe';
        if (cells.some((c) => /^\W*(w\.|w\/?o)|kampflos/i.test(c))) note = 'kampflos';
        if (games[0] == null || games[1] == null) continue;
        const tb = cells.map((c) => /<sup>\s*(\d+)/.exec(c)?.[1]).find(Boolean);
        sets.push(tb ? [+games[0], +games[1], +tb] : [+games[0], +games[1]]);
      }
      const bold = who.map((w) => /'''/.test(w));
      return { p, seed: at.map((i) => get(r, 'seed', i).replace(/\D/g, '')), sets, win: bold[0] === bold[1] ? null : bold[0] ? 0 : 1, note };
    }));
  }
  return { size, rounds };
}

/**
 * Der ganze Turnierbaum eines Artikels. Große Felder stehen dort in Teilen zu 16 und die letzten Runden in einem eigenen Plan.
 * Passt die Zahl nicht zusammen, gibt es keinen Baum.
 */
export function draw(text) {
  const plans = templates(text, /^Turnierplan\d+/).filter((t) => !t.path.some((h) => /Doppel|Qualifikation|Mixed|Rollstuhl/i.test(h)))
    // Ein Doppel steht manchmal unter einer Überschrift, die es nicht verrät.
    .filter((t) => !Object.entries(t.params).some(([k, v]) => /-team/.test(k) && /<br/i.test(v))).map(plan);
  if (!plans.length) return null;
  const size = Math.max(...plans.map((p) => p.size));
  const parts = plans.filter((p) => p.size === size), tops = plans.filter((p) => p.size !== size);
  let rounds;
  if (plans.length === 1) ({ rounds } = plans[0]);
  else {
    // Manche Teile führen eine Runde mit, die im Plan der letzten Runden noch einmal steht.
    const top = tops[0];
    if (!top) ({ rounds } = plans[0]);
    const both = parts[0].rounds.map((_, r) => parts.flatMap((p) => p.rounds[r]));
    const keep = top ? both.filter((r) => 2 * r.length > top.size) : [];
    if (top && (tops.length > 1 || 2 * top.rounds[0].length !== keep.at(-1)?.length)) return null;
    if (top) rounds = [...keep, ...top.rounds];
  }
  const players = [], index = new Map();
  const add = (p, seed) => {
    if (!p) return -1;
    if (!index.has(p.name)) { index.set(p.name, players.length); players.push({ name: p.name }); }
    const i = index.get(p.name);
    if (p.flag) players[i].flag = p.flag;
    if (p.short) players[i].short = p.short;
    if (seed) players[i].seed = Number(seed);
    return i;
  };
  const list = rounds.map((r, k) => ({ name: roundName(rounds.length - 1 - k, rounds.length), matches: r.map((m) => ({ p: m.p.map((p, i) => add(p, m.seed[i])), sets: m.sets, win: m.win, note: m.note })) }));
  if (players.length < 2) return null;
  list.forEach((r, k) => r.matches.forEach((m, i) => {
    // Ohne Fettschrift verrät die nächste Runde, wer weiter ist.
    const on = list[k + 1]?.matches[i >> 1].p[i % 2];
    if (m.win == null && m.p[0] >= 0 && m.p[1] >= 0 && on >= 0) m.win = m.p.indexOf(on) < 0 ? null : m.p.indexOf(on);
    if (m.p[0] < 0 && m.p[1] < 0 && !k) r.matches[i] = null;
  }));
  return { players, rounds: list };
}
