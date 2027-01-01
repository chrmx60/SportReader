/** Deutscher oder englischer Ländername oder Kürzel zu Flagge (public/flags) und Kurzform, wie sie im Fernsehen steht. */
import { iso } from '../../src/lib/nation.ts';

const HOME = { en: 'gb-eng', sc: 'gb-sct', wa: 'gb-wls', ni: 'gb-nir' };
const TV = { DE: 'GER', DK: 'DEN', CH: 'SUI', NL: 'NED', HR: 'CRO', PT: 'POR', GR: 'GRE', LV: 'LAT', SI: 'SLO', BG: 'BUL', DZ: 'ALG', AO: 'ANG', AE: 'UAE', CL: 'CHI', UY: 'URU', ZA: 'RSA', PY: 'PAR', PH: 'PHI', NG: 'NGR', VN: 'VIE', KW: 'KUW', IR: 'IRI', SA: 'KSA', TW: 'TPE', HK: 'HKG', MO: 'MAC' };
const SPECIAL = {
  england: [HOME.en, 'ENG'], schottland: [HOME.sc, 'SCO'], scotland: [HOME.sc, 'SCO'], wales: [HOME.wa, 'WAL'], nordirland: [HOME.ni, 'NIR'], 'northern ireland': [HOME.ni, 'NIR'],
  'hong kong': ['hk', 'HKG'], macau: ['mo', 'MAC'], "people's republic of china": ['cn', 'CHN'], 'czech republic': ['cz', 'CZE'], turkey: ['tr', 'TUR'], usa: ['us', 'USA'], 'vereinigte staaten': ['us', 'USA'],
  'bosnien-herzegowina': ['ba', 'BIH'], 'bosnien und herzegowina': ['ba', 'BIH'], 'kap verde': ['cv', 'CPV'], 'südkorea': ['kr', 'KOR'], nordmazedonien: ['mk', 'MKD'], 'färöer': ['fo', 'FRO'], bahrain: ['bh', 'BRN'],
};
const german = new Intl.DisplayNames('de', { type: 'region' });
const byName = new Map();
for (const [code, to] of iso) {
  const entry = [to.toLowerCase(), TV[to] ?? code];
  for (const lang of ['de', 'en']) { const n = new Intl.DisplayNames(lang, { type: 'region' }).of(to).toLowerCase(); if (!byName.has(n)) byName.set(n, entry); }
  if (!byName.has(code)) byName.set(code, entry);
}
export const countryOf = (name) => {
  const hit = SPECIAL[name.toLowerCase()] ?? byName.get(name.toLowerCase()) ?? byName.get(name);
  return hit && { flag: hit[0], code: hit[1], name: hit[0].includes('-') ? undefined : german.of(hit[0].toUpperCase()) };
};

/** Ländername, wie er in einer Zeile steht: USA statt Vereinigte Staaten */
const SPOKEN = { us: 'USA', gb: 'Großbritannien', ba: 'Bosnien-Herzegowina', 'gb-eng': 'England', 'gb-sct': 'Schottland', 'gb-wls': 'Wales', 'gb-nir': 'Nordirland', hk: 'Hongkong', mo: 'Macau' };
const UK = { ENG: 'england', SCO: 'scotland', WAL: 'wales', NIR: 'northern ireland' };
export const landOf = (code) => { const c = code && countryOf(UK[code] ?? code); return c && (SPOKEN[c.flag] ?? c.name); };
