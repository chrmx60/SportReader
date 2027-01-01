import { teams } from './teams.mjs';

/** Artikel der Vereine in der deutschsprachigen Wikipedia, falls sie anders heißen als in teams.mjs. */
export const articles = {
  'aev': 'Augsburger Panther', 'bremerhaven': 'Fischtown Pinguins Bremerhaven', 'landsberg': 'TSV Landsberg', 'ansbach': 'SpVgg Ansbach 09',
  'gak': 'Grazer AK', 'bremen': 'Werder Bremen', 'bielefeld': 'Arminia Bielefeld', 'dresden': 'Dynamo Dresden', 'ried': 'SV Ried',
  'kauno-zalgiris': 'FK Kauno Žalgiris', 'craiova': 'CS Universitatea Craiova', 'egnatia': 'KS Egnatia Rrogozhina', 'panathinaikos': 'Panathinaikos Athen (Fußball)', 'olympiakos': 'Olympiakos Piräus (Fußball)',
  'crystal-palace': 'Crystal Palace (Fußballverein)',
  'scm-handball': 'SC Magdeburg (Handball)', 'lemgo': 'TBV Lemgo', 'hsv-handball': 'Handball Sport Verein Hamburg', 'tvb-stuttgart': 'TVB Stuttgart',
  ...Object.fromEntries(['union-berlin', 'fc-bayern', 'frankfurt', 'koeln', 'nuernberg', 'wolfsburg', 'hoffenheim', 'stuttgart', 'leipzig', 'leverkusen', 'hsv', 'freiburg', 'mainz', 'bremen']
    .map((s) => [`${s}-frauen`, `${s === 'hoffenheim' ? 'TSG 1899 Hoffenheim' : teams.get(s).name} (Frauenfußball)`])),
};
/** Zweite Mannschaften stehen im Artikel des Vereins. */
export const second = { 'nuernberg-ii': '1. FC Nürnberg', 'augsburg-ii': 'FC Augsburg', 'fc-bayern-ii': 'FC Bayern München', 'fuerth-ii': 'SpVgg Greuther Fürth', 'hoffenheim-ii': 'TSG 1899 Hoffenheim', 'stuttgart-ii': 'VfB Stuttgart' };
/** Im Eishockey kommt der Kader aus einer Vorlage statt aus dem Artikel. */
export const templates = (title) => ['der', 'des', 'von'].map((w) => `Vorlage:Navigationsleiste Kader ${w} ${title}`);
