import { teams } from './teams.mjs';

/** Artikel der Vereine in der deutschsprachigen Wikipedia, falls sie anders heißen als in teams.mjs. */
export const articles = {
  'aev': 'Augsburger Panther', 'bremerhaven': 'Fischtown Pinguins Bremerhaven', 'landsberg': 'TSV Landsberg', 'ansbach': 'SpVgg Ansbach 09',
  'gak': 'Grazer AK', 'bremen': 'Werder Bremen', 'bielefeld': 'Arminia Bielefeld', 'dresden': 'Dynamo Dresden', 'ried': 'SV Ried',
  'kauno-zalgiris': 'FK Kauno Žalgiris', 'craiova': 'CS Universitatea Craiova', 'egnatia': 'KS Egnatia Rrogozhina', 'panathinaikos': 'Panathinaikos Athen (Fußball)', 'olympiakos': 'Olympiakos Piräus (Fußball)',
  'guetersloh': 'FC Gütersloh (2000)', 'delmenhorst': 'SV Atlas Delmenhorst (2012)', 'chemie-leipzig': 'BSG Chemie Leipzig (1997)', 'stahnsdorf': 'RSV Eintracht 1949', 'rhynern': 'Westfalia Rhynern', 'trier': 'Eintracht Trier',
  'crystal-palace': 'Crystal Palace (Fußballverein)',
  'scm-handball': 'SC Magdeburg (Handball)', 'lemgo': 'TBV Lemgo', 'hsv-handball': 'Handball Sport Verein Hamburg', 'tvb-stuttgart': 'TVB Stuttgart',
  'bayern-basketball': 'FC Bayern München (Basketball)', 'alba-berlin': 'Alba Berlin', 'niners-chemnitz': 'Niners Chemnitz', 'ludwigsburg': 'MHP Riesen Ludwigsburg', 'mbc': 'Mitteldeutscher Basketball Club',
  'rostock-seawolves': 'Rostock Seawolves', 'ratiopharm-ulm': 'Ratiopharm Ulm', 'rasta-vechta': 'SC Rasta Vechta',
  'baskonia': 'Saski Baskonia', 'anadolu-efes': 'Anadolu Efes SK', 'fenerbahce-basketball': 'Fenerbahçe (Basketball)', 'besiktas-basketball': 'Beşiktaş Istanbul (Basketball)', 'hapoel-tel-aviv': 'Hapoel Tel Aviv (Basketball)', 'maccabi-tel-aviv-basketball': 'Maccabi Tel Aviv (Basketball)', 'panathinaikos-basketball': 'Panathinaikos Athen (Basketball)', 'olympiakos-basketball': 'Olympiakos Piräus (Basketball)', 'olimpia-milano': 'Olimpia Milano', 'real-madrid-basketball': 'Real Madrid (Basketball)', 'barca-basketball': 'FC Barcelona (Basketball)', 'zalgiris-basketball': 'Žalgiris Kaunas', 'valencia-basket': 'Valencia Basket Club',
  'weiden': '1. EV Weiden', 'kassel-huskies': 'Kassel Huskies', 'memmingen-indians': 'ECDC Memmingen', 'eisbaeren-regensburg': 'EV Regensburg', 'crimmitschau': 'ETC Crimmitschau', 'towerstars': 'EV Ravensburg', 'bietigheim-steelers': 'SC Bietigheim-Bissingen',
  'psg-handball': 'Paris Saint-Germain (Handball)', 'barca-handball': 'FC Barcelona (Handball)', 'kielce': 'KS Kielce', 'veszprem': 'KC Veszprém', 'szeged': 'SC Szeged', 'plock': 'Wisła Płock (Handball)', 'sporting-handball': 'Sporting Lissabon (Handball)', 'porto-handball': 'FC Porto (Handball)',
  'aarhus-handball': 'Skanderborg AGF Håndbold', 'dinamo-bukarest-handball': 'Dinamo Bukarest (Handball)', 'partizan-handball': 'RK Partizan Belgrad', 'vardar-handball': 'RK Vardar Skopje', 'gog': 'GOG Håndbold', 'nantes-handball': 'HBC Nantes',
  'plzen-hockey': 'HC Plzeň 1929', 'roegle': 'Rögle BK', 'pardubice': 'HC Pardubice', 'tappara': 'Tappara', 'saipa': 'Saimaan Pallo', 'graz99ers': 'Graz 99ers', 'storhamar': 'Storhamar Hockey', 'fribourg': 'HC Fribourg-Gottéron', 'tychy': 'GKS Tychy (Eishockey)',
  ...Object.fromEntries(['union-berlin', 'fc-bayern', 'frankfurt', 'koeln', 'nuernberg', 'wolfsburg', 'hoffenheim', 'stuttgart', 'leipzig', 'leverkusen', 'hsv', 'freiburg', 'mainz', 'bremen']
    .map((s) => [`${s}-frauen`, `${s === 'hoffenheim' ? 'TSG 1899 Hoffenheim' : teams.get(s).name} (Frauenfußball)`])),
};
/** Zweite Mannschaften stehen im Artikel des Vereins. Fehlt eine hier, leitet ihr Name dorthin weiter und sie bekommt den Kader der ersten. */
export const second = { 'nuernberg-ii': '1. FC Nürnberg', 'augsburg-ii': 'FC Augsburg', 'fc-bayern-ii': 'FC Bayern München', 'fuerth-ii': 'SpVgg Greuther Fürth', 'hoffenheim-ii': 'TSG 1899 Hoffenheim', 'stuttgart-ii': 'VfB Stuttgart',
  'bremen-ii': 'Werder Bremen', 'hannover-ii': 'Hannover 96', 'st-pauli-ii': 'FC St. Pauli', 'hsv-ii': 'Hamburger SV', 'hertha-ii': 'Hertha BSC', 'magdeburg-ii': '1. FC Magdeburg', 'gladbach-ii': 'Borussia Mönchengladbach',
  'paderborn-ii': 'SC Paderborn 07', 'bochum-ii': 'VfL Bochum', 'schalke-ii': 'FC Schalke 04', 'freiburg-ii': 'SC Freiburg', 'frankfurt-ii': 'Eintracht Frankfurt', 'kaiserslautern-ii': '1. FC Kaiserslautern' };
/** Im Eishockey kommt der Kader aus einer Vorlage statt aus dem Artikel. */
export const templates = (title, text = '') => [...new Set([...[...text.matchAll(/\{\{\s*(Navigationsleiste Kader [^{}|]+)/g)].map((m) => `Vorlage:${m[1].trim()}`), ...['der', 'des', 'von'].map((w) => `Vorlage:Navigationsleiste Kader ${w} ${title}`)])];
/**
 * Vereine, deren Saisons die englische Wikipedia Spieler für Spieler führt (Vorverein, Vertrag, Einsätze).
 * `photos` findet auf Wikimedia Commons Bilder, die im Dateinamen den Spieler nennen.
 */
export const seasons = { '1860': { title: (y) => `${y}–${String(y + 1).slice(2)} TSV 1860 Munich season`, photos: 'intitle:"TSV 1860 Munich"' } };
