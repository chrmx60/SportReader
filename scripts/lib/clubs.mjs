/**
 * Vereinsverzeichnis (clubs.json auf dem Zweig data): jeder Verein, der je in einer Liga stand.
 * Damit behält er nach Auf- oder Abstieg Kürzel, Logo und Farben, und Aufsteiger, die config/teams.mjs
 * nicht kennt, bekommen sie von selbst. Ein Eintrag in config/teams.mjs geht immer vor.
 */
import { catalog, isKnown, kindOf, kindOfSlug, learn, namesOf, resolve, teams as catalogue } from '../../config/teams.mjs';
import { logoColors } from './color.mjs';
import { get, sleep } from './http.mjs';

/** Verzeichnis fortschreiben: wer heute in einer Liga steht, mit Sportart und letzter Liga. */
export function remember(clubs, leagues, icons = new Map()) {
  const out = new Map(clubs.map((c) => [c.slug, c]));
  // Die Liga zählt mehr als der Europapokal, die neue Saison mehr als die alte.
  for (const l of [...leagues].sort((a, b) => Number(!!b.cup) - Number(!!a.cup) || a.season - b.season)) for (const t of l.teams) {
    const old = out.get(t.slug);
    const icon = icons.get(t.slug);
    out.set(t.slug, {
      ...old, slug: t.slug, name: old?.name ?? t.name, short: old?.short ?? t.short, colors: old?.colors ?? t.colors,
      kind: kindOf(l), names: [...new Set([...(old?.names ?? []), t.name, ...(icon?.name ? [icon.name] : [])])], icon: icon?.url ?? old?.icon, source: icon?.id ?? old?.source,
      last: { key: l.key, name: l.name, season: l.season },
    });
  }
  return [...out.values()];
}

const image = async (link) => Buffer.from(await get(link, { as: 'bytes', tries: 1 }));

const SPORT = { football: 'Soccer', women: 'Soccer', hockey: 'Ice Hockey', handball: 'Handball', basketball: 'Basketball', american: 'American Football' };
const FILLER = /^(fc|sc|sv|tsv|tsg|vfb|vfl|ssv|msv|spvgg|sg|bsc|ev|ec|ehc|erc|hc|hsg|tv|afc|cf|ac|as|us|ss|rc|cd|ud|sd|sk|fk|sl|fsv|vfr|bv|if|hf|hk|hockey|ishockey|club|frauen|the|de|und|and|ii)$/;
const words = (s) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !/^\d+\.?$/.test(w));
const core = (s) => words(s).filter((w) => !FILLER.test(w));
const reserve = (s) => /\b(II|U ?\d\d|B)$/i.test(s.trim());

/** Der Treffer der Suche, der sicher derselbe Verein ist. Lieber keiner als ein falscher. */
export function pick(club, found) {
  const fits = (found ?? []).filter((t) => t.strSport === SPORT[club.kind] && (t.strGender === 'Female') === (club.kind === 'women'));
  const exact = club.source && fits.find((t) => t.idTeam === club.source);
  if (exact) return exact;
  const same = fits.filter((t) => [t.strTeam, ...(t.strTeamAlternate ?? '').split(',')].filter(Boolean).some((n) => {
    if (reserve(n) !== reserve(club.name)) return false;
    const a = core(n), b = core(club.name);
    return a.length > 0 && a.length === b.length && a.every((w) => b.includes(w));
  }));
  return same.length === 1 ? same[0] : null;
}

const hex = (c) => (/^#[0-9a-f]{6}$/i.test(c ?? '') ? c.toUpperCase() : null);
const url = (s) => (s ? `https://${s.replace(/^https?:\/\//, '')}` : null);
export function enrich(club, t) {
  const [a, b] = [hex(t.strColour1), hex(t.strColour2)];
  const links = [['Instagram', t.strInstagram], ['Facebook', t.strFacebook], ['YouTube', t.strYoutube], ['X', t.strTwitter], ['Website', t.strWebsite]]
    .flatMap(([label, s]) => (url(s) ? [{ label, url: url(s) }] : []));
  return {
    ...club, logo: t.strBadge || undefined, links, ...(a && { colors: [a, b ?? '#FFFFFF'] }),
    names: [...new Set([...club.names, t.strTeam, ...(t.strTeamAlternate ?? '').split(',').map((n) => n.trim())].filter(Boolean))],
  };
}

/** Derselbe Verein unter einer anderen Schreibweise: gleiche Namen bis auf Kürzel wie FC und SV, und nur ein Kandidat. */
export function sameClub(name, known, taken = new Set()) {
  const b = core(name);
  if (!b.length) return null;
  const hits = new Set(known.filter(([n, slug]) => { const a = core(n); return !taken.has(slug) && reserve(n) === reserve(name) && a.length === b.length && a.every((w) => b.includes(w)); }).map(([, slug]) => slug));
  return hits.size === 1 ? [...hits][0] : null;
}

/**
 * Unbekannte Vereine einer Liga zuordnen, meist Aufsteiger. Erst über den Namen, dann über die Suche von TheSportsDB:
 * Ist es ein bekannter Verein unter anderem Namen, behält er sein Kürzel. Sonst kommt er mit Logo, Farben und Kanälen neu dazu.
 * Ist das Kontingent erschöpft, bricht es ab. Was gefunden ist, bleibt, der nächste Lauf macht weiter.
 */
export async function identify(cfg, teams, clubs, stamp, budget, { fetch = get, wait = sleep, picture = image } = {}) {
  const kind = kindOf(cfg);
  const list = [...new Map(teams.map((t) => [t.name, t])).values()].map((t) => ({ ...t, team: resolve(t.name, t.short, kind) }));
  const taken = new Set(list.filter((t) => isKnown(t.team.slug)).map((t) => t.team.slug));
  const alias = (slug, name) => {
    let c = clubs.find((x) => x.slug === slug);
    if (!c) clubs.push(c = { ...catalogue.get(slug), kind, names: [] }); // steht in config/teams.mjs, war aber noch in keiner Liga
    c.names = [...new Set([...c.names, name])]; taken.add(slug); learn([c]);
    console.log(`${cfg.key}: ${name} ist ${c.name}`);
  };
  for (const { team, name, id, icon } of list) {
    if (isKnown(team.slug)) continue;
    const known = namesOf(kind);
    const twin = sameClub(name, known, taken);
    if (twin) { alias(twin, name); continue; }
    const club = { ...team, kind, names: [...new Set([team.name, name])], icon, source: id, askedAt: stamp };
    const title = name.replace(/ Frauen$/, '');
    let hit = null;
    for (const q of new Set([title, core(title).join(' '), team.short])) {
      if (!q) continue;
      if (budget.left-- <= 0) throw new Error('neue Vereine folgen beim nächsten Lauf');
      const r = await fetch(`https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(q)}`, { tries: 1 });
      await wait(3000);
      if ((hit = pick(club, r.teams))) break;
    }
    const other = hit && [hit.strTeam, ...(hit.strTeamAlternate ?? '').split(',')].map((n) => resolve(n.trim(), '', kind).slug).find((slug) => kindOfSlug(slug) === kind && !taken.has(slug));
    const old = hit && !other && sameClub(hit.strTeam, known, taken);
    if (other || old) { alias(other || old, name); continue; }
    const found = hit ? enrich(club, hit) : club;
    // Die Quelle kennt oft keine Vereinsfarben, dann entscheidet das Logo.
    if (found.colors === club.colors && found.logo) found.colors = await picture(`${found.logo}/tiny`).then(logoColors).catch(() => null) ?? club.colors;
    clubs.push(found);
    learn([clubs.at(-1)]);
    console.log(`${cfg.key}: neuer Verein ${name}, ${hit ? `gefunden als ${hit.strTeam}` : 'ohne Treffer in der Suche'}`);
  }
}

/** So steht ein Verein in den Dateien der App. */
export const shown = (t, clubs) => {
  const c = !catalog.has(t.slug) && clubs.get(t.slug);
  return c ? { ...t, name: c.name, short: c.short, colors: c.colors, links: c.links ?? t.links, logo: c.logo ?? c.icon } : t;
};

/** Ändert sich die Zahl der Vereine, rutschen die Zonen am Tabellenende mit. `size`: für so viele Vereine sind sie eingetragen. */
export function fitZones(cfg, teams) {
  const by = cfg.size ? teams - cfg.size : 0;
  if (!by) return { zones: cfg.zones ?? [], goals: cfg.goals };
  const shift = (r) => (r > cfg.size / 2 ? r + by : r);
  const move = (list) => list?.map((z) => ({ ...z, ...(z.from && { from: shift(z.from) }), ...(z.to && { to: shift(z.to) }) }));
  return { zones: move(cfg.zones) ?? [], goals: move(cfg.goals) };
}
