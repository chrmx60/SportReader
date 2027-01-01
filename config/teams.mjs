/**
 * Vereinskatalog. Jede Zeile: slug, Name, Kurzname, Farben, weitere Namen in den Quellen.
 * Ein Verein behält seinen slug auch nach Auf- oder Abstieg.
 * Fehlt ein Verein, läuft er trotzdem mit: Name aus der Quelle, neutrale Farben.
 */
const rows = [
  // Regionalliga Bayern
  ['1860', 'TSV 1860 München', '1860', '#5BA4DC #FFFFFF', '1860 Munich|1860 München'],
  ['memmingen', 'FC Memmingen', 'Memmingen', '#D8232A #FFFFFF', 'Memmingen'],
  ['buchbach', 'TSV Buchbach', 'Buchbach', '#D8232A #FFFFFF', 'Buchbach'],
  ['nuernberg-ii', '1. FC Nürnberg II', 'Nürnberg II', '#8E1B34 #FFFFFF', 'Nürnberg II'],
  ['illertissen', 'FV Illertissen', 'Illertissen', '#1F4E9E #FFFFFF', 'Illertissen'],
  ['unterhaching', 'SpVgg Unterhaching', 'Unterhaching', '#D8232A #1F3F8F', 'Unterhaching'],
  ['augsburg-ii', 'FC Augsburg II', 'Augsburg II', '#BA3733 #46714D', 'Augsburg II'],
  ['bayreuth', 'SpVgg Bayreuth', 'Bayreuth', '#F5D21F #111111', 'Bayreuth|SpVgg Oberfranken Bayreuth'],
  ['fc-bayern-ii', 'FC Bayern München II', 'Bayern II', '#DC052D #FFFFFF', 'Bayern Munich II|Bayern München II'],
  ['schwaben-augsburg', 'TSV Schwaben Augsburg', 'Schwaben', '#6A2C86 #FFFFFF', 'Schwaben Augsburg'],
  ['eichstaett', 'VfB Eichstätt', 'Eichstätt', '#1E7A3C #FFFFFF', 'Eichstätt'],
  ['schweinfurt', '1. FC Schweinfurt 05', 'Schweinfurt', '#1E7A3C #FFFFFF', 'Schweinfurt|1. FC Schweinfurt 1905'],
  ['burghausen', 'SV Wacker Burghausen', 'Burghausen', '#111111 #FFFFFF', 'Wacker Burghausen'],
  ['eltersdorf', 'SC Eltersdorf', 'Eltersdorf', '#1F4E9E #FFFFFF', 'Eltersdorf'],
  ['vilzing', 'DJK Vilzing', 'Vilzing', '#F0C419 #111111', 'Vilzing'],
  ['ansbach', 'SpVgg Ansbach', 'Ansbach', '#111111 #FFFFFF', 'Ansbach 09|Ansbach'],
  ['aubstadt', 'TSV Aubstadt', 'Aubstadt', '#1F4E9E #FFFFFF', 'Aubstadt'],
  ['landsberg', 'TSV 1882 Landsberg', 'Landsberg', '#D8232A #FFFFFF', 'Landsberg'],
  ['fuerth-ii', 'SpVgg Greuther Fürth II', 'Fürth II', '#1E8A3C #FFFFFF', 'Greuther Fürth II'],
  // PENNY DEL
  ['aev', 'Augsburger Panther', 'Augsburg', '#C8102E #00714A', 'AEV'],
  ['ehc-muenchen', 'EHC Red Bull München', 'München', '#14264B #D4003B', 'Red Bull München|EHC München'],
  ['eisbaeren-berlin', 'Eisbären Berlin', 'Berlin', '#12284B #C8102E', ''],
  ['nuernberg-ice-tigers', 'Nürnberg Ice Tigers', 'Nürnberg', '#0E2A47 #C8102E', ''],
  ['adler-mannheim', 'Adler Mannheim', 'Mannheim', '#003A70 #D50032', ''],
  ['straubing', 'Straubing Tigers', 'Straubing', '#1B5FAA #FFFFFF', ''],
  ['erc-ingolstadt', 'ERC Ingolstadt', 'Ingolstadt', '#003C71 #D9A400', ''],
  ['bremerhaven', 'Pinguins Bremerhaven', 'Bremerhaven', '#C8102E #111111', 'Fischtown Pinguins'],
  ['koelner-haie', 'Kölner Haie', 'Köln', '#D5001C #111111', ''],
  ['iserlohn', 'Iserlohn Roosters', 'Iserlohn', '#003E7E #FFD100', ''],
  ['schwenningen', 'Schwenninger Wild Wings', 'Schwenningen', '#0056A4 #FFFFFF', ''],
  ['krefeld', 'Krefeld Pinguine', 'Krefeld', '#111111 #FFD100', ''],
  // Handball-Bundesliga. Trägt ein Verein schon ein Fußball-Kürzel, endet das Handball-Kürzel auf -handball.
  ['thw-kiel', 'THW Kiel', 'Kiel', '#111111 #FFFFFF', ''],
  ['lemgo', 'TBV Lemgo Lippe', 'Lemgo', '#004A99 #FFFFFF', 'TBV Lemgo'],
  ['fuechse-berlin', 'Füchse Berlin', 'Füchse', '#006B3F #FFFFFF', ''],
  ['melsungen', 'MT Melsungen', 'Melsungen', '#C8102E #FFFFFF', ''],
  ['flensburg', 'SG Flensburg-Handewitt', 'Flensburg', '#003A7D #E3000F', ''],
  ['eisenach', 'ThSV Eisenach', 'Eisenach', '#00569D #FFFFFF', ''],
  ['tvb-stuttgart', 'TVB Stuttgart', 'Stuttgart', '#0067B1 #FFFFFF', 'TVB 1898 Stuttgart'],
  ['bergischer-hc', 'Bergischer HC', 'Bergischer HC', '#003C7D #FFFFFF', ''],
  ['goeppingen', 'Frisch Auf Göppingen', 'Göppingen', '#007A3D #FFFFFF', 'TPSG Frisch Auf Göppingen'],
  ['hc-erlangen', 'HC Erlangen', 'Erlangen', '#C8102E #003A7D', ''],
  ['gummersbach', 'VfL Gummersbach', 'Gummersbach', '#004C97 #FFFFFF', ''],
  ['scm-handball', 'SC Magdeburg', 'Magdeburg', '#00843D #C8102E', ''],
  ['hannover-burgdorf', 'TSV Hannover-Burgdorf', 'Hannover', '#00853F #FFFFFF', ''],
  ['rhein-neckar-loewen', 'Rhein-Neckar Löwen', 'Löwen', '#FFD100 #002F6C', ''],
  ['balingen', 'HBW Balingen-Weilstetten', 'Balingen', '#D5001C #FFFFFF', ''],
  ['hsv-handball', 'Handball Sport Verein Hamburg', 'Hamburg', '#005CA9 #FFFFFF', ''],
  ['wetzlar', 'HSG Wetzlar', 'Wetzlar', '#00843D #FFFFFF', ''],
  ['bietigheim', 'SG BBM Bietigheim', 'Bietigheim', '#111111 #C8102E', ''],
  // frühere DEL-Vereine, für ältere Saisons in der Statistik
  ['duesseldorfer-eg', 'Düsseldorfer EG', 'Düsseldorf', '#E2001A #FFD700', ''],
  ['dresdner-eisloewen', 'Dresdner Eislöwen', 'Dresden', '#0B4DA2 #FFFFFF', ''],
  ['bietigheim-steelers', 'Bietigheim Steelers', 'Bietigheim', '#00843D #FFFFFF', 'SC Bietigheim-Bissingen'],
  ['loewen-frankfurt', 'Löwen Frankfurt', 'Frankfurt', '#12284B #E87722', ''],
  ['wolfsburg-grizzlys', 'Grizzlys Wolfsburg', 'Wolfsburg', '#F58220 #111111', ''],
  // Bundesliga Österreich
  ['rapid-wien', 'SK Rapid Wien', 'Rapid', '#00843D #FFFFFF', 'Rapid Wien|Rapid Vienna'],
  ['salzburg', 'FC Red Bull Salzburg', 'Salzburg', '#FFFFFF #D50032', 'Red Bull Salzburg|RB Salzburg'],
  ['lask', 'LASK', 'LASK', '#111111 #FFFFFF', 'LASK Linz'],
  ['sturm-graz', 'SK Sturm Graz', 'Sturm Graz', '#111111 #FFFFFF', 'Sturm Graz'],
  ['hartberg', 'TSV Hartberg', 'Hartberg', '#0A4DA2 #FFFFFF', ''],
  ['ried', 'SV Ried', 'Ried', '#111111 #1E8A3C', ''],
  ['altach', 'SCR Altach', 'Altach', '#FFD800 #111111', 'Rheindorf Altach'],
  ['wsg-tirol', 'WSG Tirol', 'WSG Tirol', '#1E8A3C #FFFFFF', 'WSG Swarovski Tirol'],
  ['austria-wien', 'FK Austria Wien', 'Austria Wien', '#5B2A86 #FFFFFF', 'Austria Wien|Austria Vienna'],
  ['austria-lustenau', 'SC Austria Lustenau', 'Lustenau', '#1E8A3C #FFFFFF', 'Austria Lustenau'],
  ['gak', 'Grazer AK', 'GAK', '#D0021B #FFFFFF', 'GAK 1902|Grazer AK 1902'],
  ['wac', 'Wolfsberger AC', 'WAC', '#111111 #FFFFFF', ''],
  // Bundesliga
  ['leverkusen', 'Bayer 04 Leverkusen', 'Leverkusen', '#E32221 #111111', ''],
  ['freiburg', 'SC Freiburg', 'Freiburg', '#D0021B #FFFFFF', ''],
  ['dortmund', 'Borussia Dortmund', 'Dortmund', '#FDE100 #111111', ''],
  ['fc-bayern', 'FC Bayern München', 'Bayern', '#DC052D #FFFFFF', ''],
  ['leipzig', 'RB Leipzig', 'Leipzig', '#FFFFFF #DD0741', ''],
  ['augsburg', 'FC Augsburg', 'Augsburg', '#BA3733 #46714D', ''],
  ['elversberg', 'SV 07 Elversberg', 'Elversberg', '#111111 #FFFFFF', ''],
  ['frankfurt', 'Eintracht Frankfurt', 'Frankfurt', '#E1000F #111111', ''],
  ['bremen', 'SV Werder Bremen', 'Bremen', '#1D9053 #FFFFFF', ''],
  ['hoffenheim', 'TSG Hoffenheim', 'Hoffenheim', '#1961B5 #FFFFFF', 'TSG 1899 Hoffenheim'],
  ['koeln', '1. FC Köln', 'Köln', '#FFFFFF #ED1C24', ''],
  ['mainz', '1. FSV Mainz 05', 'Mainz', '#C3141E #FFFFFF', ''],
  ['stuttgart', 'VfB Stuttgart', 'Stuttgart', '#FFFFFF #E32219', ''],
  ['hsv', 'Hamburger SV', 'HSV', '#0A3F86 #FFFFFF', ''],
  ['paderborn', 'SC Paderborn 07', 'Paderborn', '#005CA9 #111111', ''],
  ['schalke', 'FC Schalke 04', 'Schalke', '#004D9D #FFFFFF', ''],
  ['union-berlin', '1. FC Union Berlin', 'Union Berlin', '#EB1923 #FFED00', ''],
  ['gladbach', 'Borussia Mönchengladbach', 'Gladbach', '#FFFFFF #111111', ''],
  // 2. Bundesliga
  ['hertha', 'Hertha BSC', 'Hertha', '#005CA9 #FFFFFF', ''],
  ['magdeburg', '1. FC Magdeburg', 'Magdeburg', '#0065B3 #FFFFFF', ''],
  ['wolfsburg', 'VfL Wolfsburg', 'Wolfsburg', '#65B32E #FFFFFF', ''],
  ['nuernberg', '1. FC Nürnberg', 'Nürnberg', '#8E1B34 #FFFFFF', ''],
  ['kaiserslautern', '1. FC Kaiserslautern', 'Lautern', '#D0021B #FFFFFF', ''],
  ['bochum', 'VfL Bochum', 'Bochum', '#005CA9 #FFFFFF', ''],
  ['dresden', 'Dynamo Dresden', 'Dresden', '#FFD800 #111111', 'SG Dynamo Dresden'],
  ['heidenheim', '1. FC Heidenheim', 'Heidenheim', '#E2001A #003B79', '1. FC Heidenheim 1846'],
  ['hannover', 'Hannover 96', 'Hannover', '#C8102E #009A44', ''],
  ['bielefeld', 'Arminia Bielefeld', 'Bielefeld', '#004E95 #FFFFFF', 'DSC Arminia Bielefeld'],
  ['st-pauli', 'FC St. Pauli', 'St. Pauli', '#624839 #FFFFFF', ''],
  ['darmstadt', 'SV Darmstadt 98', 'Darmstadt', '#004E9E #FFFFFF', ''],
  ['braunschweig', 'Eintracht Braunschweig', 'Braunschweig', '#FFDD00 #0A3F86', ''],
  ['kiel', 'Holstein Kiel', 'Kiel', '#005CA9 #E2001A', ''],
  ['cottbus', 'Energie Cottbus', 'Cottbus', '#E2001A #FFFFFF', 'FC Energie Cottbus'],
  ['osnabrueck', 'VfL Osnabrück', 'Osnabrück', '#5B2A86 #FFFFFF', ''],
  ['fuerth', 'SpVgg Greuther Fürth', 'Fürth', '#1E8A3C #FFFFFF', ''],
  ['karlsruhe', 'Karlsruher SC', 'Karlsruhe', '#0A56A4 #FFFFFF', ''],
  // 3. Liga
  ['viktoria-koeln', 'Viktoria Köln', 'Viktoria Köln', '#D0021B #111111', 'FC Viktoria Köln'],
  ['duisburg', 'MSV Duisburg', 'Duisburg', '#0064B2 #FFFFFF', ''],
  ['essen', 'Rot-Weiss Essen', 'Essen', '#E2001A #FFFFFF', ''],
  ['aachen', 'Alemannia Aachen', 'Aachen', '#FFD800 #111111', ''],
  ['saarbruecken', '1. FC Saarbrücken', 'Saarbrücken', '#0A3F86 #111111', ''],
  ['hoffenheim-ii', 'TSG Hoffenheim II', 'Hoffenheim II', '#1961B5 #FFFFFF', 'TSG 1899 Hoffenheim II'],
  ['ingolstadt', 'FC Ingolstadt 04', 'Ingolstadt', '#111111 #E2001A', ''],
  ['wiesbaden', 'SV Wehen Wiesbaden', 'Wiesbaden', '#E2001A #111111', ''],
  ['rostock', 'Hansa Rostock', 'Rostock', '#0A5CA8 #FFFFFF', 'F.C. Hansa Rostock'],
  ['mannheim', 'SV Waldhof Mannheim', 'Waldhof', '#0A4DA2 #111111', ''],
  ['duesseldorf', 'Fortuna Düsseldorf', 'Düsseldorf', '#DA251D #FFFFFF', ''],
  ['muenster', 'Preußen Münster', 'Münster', '#00693E #111111', 'SC Preußen Münster'],
  ['stuttgart-ii', 'VfB Stuttgart II', 'Stuttgart II', '#FFFFFF #E32219', ''],
  ['verl', 'SC Verl', 'Verl', '#111111 #FFFFFF', ''],
  ['meppen', 'SV Meppen', 'Meppen', '#0A4DA2 #FFFFFF', ''],
  ['regensburg', 'Jahn Regensburg', 'Regensburg', '#E2001A #FFFFFF', 'SSV Jahn Regensburg'],
  ['grossaspach', 'SG Sonnenhof Großaspach', 'Großaspach', '#E2001A #111111', ''],
  ['wuerzburg', 'Würzburger Kickers', 'Würzburg', '#D0021B #FFFFFF', 'FC Würzburger Kickers'],
  ['fortuna-koeln', 'Fortuna Köln', 'Fortuna Köln', '#D0021B #FFFFFF', 'SC Fortuna Köln'],
  ['havelse', 'TSV Havelse', 'Havelse', '#D0021B #FFFFFF', ''],
];

/**
 * Zusätzliche Nachrichtenquellen und offizielle Kanäle, alles optional.
 * `queries`: Suchbegriffe. Der erste läuft immer, die übrigen reihum.
 *   order 'best' sortiert nach Treffergüte statt Datum, lang 'en' sucht in englischen Medien.
 * `strong`, `weak`, `context`, `hosts`: siehe relevant() in scripts/lib/news.mjs.
 */
const extras = {
  1860: {
    queries: [
      { q: '"TSV 1860" OR "1860 München"' },
      { q: '"1860 München"', order: 'best' },
      { q: '1860 Löwen Giesing' },
      { q: 'Grünwalder Stadion' },
      { q: '"TSV 1860" Ismaik' },
      { q: '"Münchner Löwen" Fußball' },
      { q: '"1860 Munich"', lang: 'en' },
      { q: '1860 site:tz.de' },
      { q: '1860 site:merkur.de' },
      { q: '1860 site:abendzeitung-muenchen.de' },
      // Ohne die Vielschreiber: so kommen Medien nach vorn, die nur ab und zu berichten.
      { q: '"TSV 1860" -site:tz.de -site:merkur.de -site:abendzeitung-muenchen.de -site:sechzger.de' },
    ],
    // Es gibt weitere Vereine namens TSV 1860, etwa in Rosenheim und Weißenburg.
    strong: /TSV 1860(?! (Rosenheim|Wei(ß|ss)enburg|Ansbach|Staffelstein|Hanau|Stralsund|Spandau))|1860 (München|Munich)|München(er)? 1860|\b1860-\p{Lu}|Münch(e)?ner Löwen|Sechzger|Grünwalder Stadion|Ismaik/u,
    weak: /\b1860\b|Löwen|Sechzig\b/,
    context: /Giesing|Regionalliga Bayern|Löwen-?(fans?|trainer|coach|präsident|reporter|profi)|1860.*Löwen|Löwen.*1860/i,
    hosts: ['1860muenchen.com', 'tsv1860.de', 'sechzger.de', 'dieblaue24.de', 'dieblaue24.com'],
    feeds: [
      { url: 'https://www.dieblaue24.com/feed', source: 'dieblaue24' },
      { url: 'https://sechzger.de/feed/', source: 'sechzger.de' },
      { url: 'https://rss.sueddeutsche.de/rss/Sport', source: 'Süddeutsche Zeitung' },
      { url: 'https://newsfeed.kicker.de/team/1860-muenchen', source: 'kicker', all: true },
      { youtube: 'UCKX6GeFLf7bsbQip-9EsCIA', source: 'Löwen-TV' },
    ],
    links: [
      ['Instagram', 'https://www.instagram.com/tsv1860'],
      ['Facebook', 'https://www.facebook.com/TSV1860'],
      ['YouTube', 'https://www.youtube.com/tsv1860tv'],
      ['X', 'https://x.com/TSV1860'],
      ['Website', 'https://1860muenchen.com/'],
    ],
  },
  'rapid-wien': {
    queries: [
      { q: '"Rapid Wien" OR "SK Rapid"' },
      { q: '"Rapid Wien"', order: 'best' },
      { q: 'Rapid Hütteldorf Bundesliga' },
      { q: '"Rapid Vienna"', lang: 'en' },
    ],
    strong: /Rapid Wien|SK Rapid|Rapid Vienna|Rapidler|Hütteldorf/,
    weak: /\bRapid\b(?! (Bukarest|Bucure|Bucharest))/,
    context: /Wien|Bundesliga|Trainer|Derby|Stürmer|Austria|LASK|Sturm|Salzburg/,
    hosts: ['skrapid.at'],
    feeds: [{ youtube: 'UCq5b1tgLbHM4DWzXdxxM1yQ', source: 'SK Rapid' }],
    links: [
      ['Instagram', 'https://www.instagram.com/skrapid1899/'],
      ['Facebook', 'https://www.facebook.com/skrapid/'],
      ['YouTube', 'https://www.youtube.com/@skrapidtv'],
      ['TikTok', 'https://www.tiktok.com/@skrapid1899'],
      ['X', 'https://x.com/skrapid'],
      ['Website', 'https://www.skrapid.at/'],
    ],
  },
  aev: {
    nick: 'AEV',
    queries: [
      { q: '"Augsburger Panther"' },
      { q: '"Augsburger Panther"', order: 'best' },
      { q: '"Augsburger EV" OR AEV Eishockey' },
      { q: 'Augsburg Eishockey DEL' },
      { q: 'Curt-Frenzel-Stadion' },
      { q: '"Augsburg Panthers" hockey', lang: 'en' },
      { q: '"Augsburger Panther" -site:augsburger-allgemeine.de -site:presse-augsburg.de -site:kicker.de' },
    ],
    strong: /Augsburger? Panther|Augsburger EV|AEV-Panther|Curt-Frenzel/,
    weak: /\bAEV\b|Augsburg/,
    context: /Eishockey|\bDEL\b|Panther|Eisbären|Wild Wings|Ice Tigers|Haie|Roosters|Pinguins|Grizzlys|hockey/i,
    hosts: ['aev-panther.de'],
    feeds: [
      { url: 'https://presse-augsburg.de/feed/', source: 'Presse Augsburg' },
      { url: 'https://www.augsburger-allgemeine.de/rss', source: 'Augsburger Allgemeine' },
      { url: 'https://www.daz-augsburg.de/feed/', source: 'Die Augsburger Zeitung' },
      { url: 'https://www.radio-augsburg.de/feed/', source: 'Radio Augsburg' },
      { youtube: 'UCDxx8cR8s-_qpt5PJW_ooow', source: 'Augsburger Panther' },
    ],
    links: [
      ['Instagram', 'https://www.instagram.com/aevpanther'],
      ['Facebook', 'https://www.facebook.com/aevpanther'],
      ['YouTube', 'https://www.youtube.com/augsburgerpantherde'],
      ['TikTok', 'https://www.tiktok.com/@aevpanther'],
      ['Website', 'https://www.aev-panther.de/'],
    ],
  },
};

const norm = (s) => s.toLowerCase().trim();
export const slugify = (s) =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const byName = new Map();
export const teams = new Map();
for (const [slug, name, short, colors, aliases] of rows) {
  const team = { slug, name, short, colors: colors.split(' ') };
  teams.set(slug, team);
  for (const n of [name, ...aliases.split('|')]) if (n) byName.set(norm(n), team);
}

/** Findet den Verein zu einem Namen aus einer Datenquelle. */
export function resolve(name, short) {
  return byName.get(norm(name)) ?? { slug: slugify(name), name, short: short || name, colors: ['#8E8E93', '#C7C7CC'] };
}

const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const CONTEXT = {
  football: /Fußball|Fussball|\b[123]\. Liga|[Bb]undesliga|Regionalliga|Pokal|Trainer|Stürmer|Torwart|Spieltag|Transfer/,
  hockey: /\bDEL\b|hockey/i,
  handball: /Handball|\bHBL\b|\bEHF\b/i,
};
/** Ohne eigene Angaben: voller Name reicht, der Kurzname (oft nur die Stadt) braucht die Sportart dazu. */
export function newsConfig(team, sport = 'football') {
  const x = extras[team.slug] ?? {};
  const names = [team.name, ...(rows.find((r) => r[0] === team.slug)?.[4].split('|') ?? [])].filter(Boolean);
  const any = (list) => `(?<![\\p{L}\\d])(${list.map(escape).join('|')})(?![\\p{L}\\d])${/ II$/.test(team.name) ? '' : '(?! II)'}`;
  return {
    queries: x.queries ?? [{ q: `"${team.name}"` }],
    strong: x.strong ?? new RegExp(any(names), 'iu'),
    weak: x.queries ? x.weak : new RegExp(any([team.short]), 'u'),
    context: x.queries ? x.context : CONTEXT[sport],
    hosts: x.hosts ?? [],
    feeds: x.feeds ?? [],
  };
}
export const linksOf = (slug) => (extras[slug]?.links ?? []).map(([label, url]) => ({ label, url }));

/** Rufname für den Vereinswechsel, falls er vom Kurznamen abweicht. */
export const nickOf = (slug) => extras[slug]?.nick;

/** Diese Vereine werden bei jedem Lauf aktualisiert, alle anderen reihum. */
export const priority = ['1860', 'aev', 'rapid-wien'];
