/** Turniere und Pokale von OpenLigaDB: alle Runden in einem Abruf. */
import { resolve, slugify } from '../../config/teams.mjs';
import { fromOpenLiga } from '../../src/lib/openliga.ts';
import { countryOf } from '../lib/country.mjs';
import { get } from '../lib/http.mjs';

const surname = (name) => name.trim().split(/\s+/).slice(1).join(' ') || name.trim();
/** „Flag_of_the_Netherlands.svg“ nennt das Land eines Spielers */
const flagIn = (url = '') => countryOf((/Flag_of_(?:the_)?([^/.(]+)/.exec(decodeURIComponent(url))?.[1] ?? '').replaceAll('_', ' ').trim())?.flag;

export function teamFrom(t, kind, sport) {
  const name = t.teamName.replace(/\s+/g, ' ').trim();
  if (kind === 'club') { const { slug, name: full, short, colors } = resolve(name, t.shortName?.trim(), sport); return { slug, name: full, short, colors }; }
  if (kind === 'player') return { slug: slugify(name), name, short: name, code: surname(name), flag: flagIn(t.teamIconUrl), colors: [] };
  const land = countryOf(name);
  return { slug: land?.code.toLowerCase() ?? slugify(name), name, short: name, code: land?.code ?? t.shortName, flag: land?.flag, colors: [] };
}

export function toCup(raw, cfg, season, now) {
  const teams = new Map();
  const use = (t) => { const team = teamFrom(t, cfg.teams, cfg.kind); teams.set(team.slug, team); return team.slug; };
  const matches = raw.map((m) => ({ ...fromOpenLiga(m, now), home: use(m.team1), away: use(m.team2) })).sort((a, b) => a.utc.localeCompare(b.utc) || a.id.localeCompare(b.id));
  return { sport: cfg.kind, season, own: cfg.own, teams: [...teams.values()], matches };
}

export async function load(cfg, { now }) {
  const d = new Date(now);
  const year = cfg.season ?? (d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1);
  const fetchYear = (y) => get(`https://api.openligadb.de/getmatchdata/${cfg.id}/${y}`);
  let season = year, raw = await fetchYear(year);
  // Im Sommer ist der neue Pokal oft noch nicht ausgelost.
  if (!raw.length && !cfg.season) raw = await fetchYear(--season);
  if (!raw.length) throw new Error('keine Spiele');
  return { events: [], rankings: [], details: new Map(), state: {}, cup: toCup(raw, cfg, season, now) };
}
