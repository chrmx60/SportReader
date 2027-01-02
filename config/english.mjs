/**
 * Wie Vereine in englischen Medien heißen, wenn es vom deutschen Namen abweicht.
 * Ein einzelnes Wort (Chelsea, Nice) gilt nur zusammen mit der Sportart.
 */
const clubs = {
  'FC Bayern München': 'Bayern Munich', 'FC Bayern München Basketball': 'Bayern Munich', 'EHC Red Bull München': 'Red Bull Munich',
  'Bayer 04 Leverkusen': 'Bayer Leverkusen', 'FC Schalke 04': 'Schalke', 'SV Werder Bremen': 'Werder Bremen', 'SC Freiburg': 'Freiburg', 'FC Augsburg': 'Augsburg',
  'TSG Hoffenheim': 'Hoffenheim', 'VfB Stuttgart': 'Stuttgart', '1. FSV Mainz 05': 'Mainz', '1. FC Union Berlin': 'Union Berlin', '1. FC Köln': 'FC Cologne', 'SC Paderborn 07': 'Paderborn',
  'SV 07 Elversberg': 'Elversberg', 'Hamburger SV': 'Hamburg', 'VfL Wolfsburg': 'Wolfsburg', 'VfL Bochum': 'Bochum', 'Hertha BSC': 'Hertha Berlin', 'Hannover 96': 'Hannover',
  '1. FC Nürnberg': 'FC Nuremberg', 'SV Darmstadt 98': 'Darmstadt', 'SpVgg Greuther Fürth': 'Greuther Furth', '1. FC Magdeburg': 'Magdeburg', '1. FC Heidenheim': 'Heidenheim', '1. FC Kaiserslautern': 'Kaiserslautern',
  'Eisbären Berlin': 'Eisbaren Berlin', 'FC Red Bull Salzburg': 'Red Bull Salzburg',
  'AFC Bournemouth': 'Bournemouth', 'AFC Sunderland': 'Sunderland', 'FC Arsenal': 'Arsenal', 'FC Brentford': 'Brentford', 'FC Chelsea': 'Chelsea', 'FC Everton': 'Everton', 'FC Fulham': 'Fulham', 'FC Liverpool': 'Liverpool',
  'CA Osasuna': 'Osasuna', 'Deportivo La Coruña': 'Deportivo La Coruna', 'Deportivo Alavés': 'Alaves', 'Espanyol Barcelona': 'Espanyol', 'FC Elche': 'Elche', 'FC Getafe': 'Getafe', 'FC Málaga': 'Malaga', 'FC Sevilla': 'Sevilla', 'FC Valencia': 'Valencia', 'FC Villarreal': 'Villarreal', 'Real Betis Sevilla': 'Real Betis', 'UD Levante': 'Levante', 'Athletic Bilbao': 'Athletic Club',
  'AC Florenz': 'Fiorentina', 'AC Mailand': 'AC Milan', 'AC Monza': 'Monza', 'AS Rom': 'AS Roma', 'Atalanta Bergamo': 'Atalanta', 'Cagliari Calcio': 'Cagliari', 'CFC Genua': 'Genoa', 'FC Bologna': 'Bologna', 'FC Turin': 'Torino', 'FC Venedig': 'Venezia', 'Frosinone Calcio': 'Frosinone', 'Inter Mailand': 'Inter Milan', 'Juventus Turin': 'Juventus', 'Lazio Rom': 'Lazio', 'Parma Calcio': 'Parma', 'SSC Neapel': 'Napoli', 'Udinese Calcio': 'Udinese', 'US Lecce': 'Lecce', 'US Sassuolo Calcio': 'Sassuolo',
  'AC Le Havre': 'Le Havre', 'AJ Auxerre': 'Auxerre', 'ES Troyes AC': 'Troyes', 'FC Lorient': 'Lorient', 'FC Toulouse': 'Toulouse', 'OGC Nizza': 'OGC Nice', 'Olympique Lyon': 'Olympique Lyonnais', 'OSC Lille': 'Lille', 'Racing Straßburg': 'Strasbourg', 'SCO Angers': 'Angers', 'Stade Brest': 'Stade Brestois', 'Stade Rennes': 'Stade Rennais',
  'Ajax Amsterdam': 'Ajax', 'FC Twente Enschede': 'FC Twente', 'Feyenoord Rotterdam': 'Feyenoord', 'Willem II Tilburg': 'Willem II',
  'AEK Athen': 'AEK Athens', 'FC Brügge': 'Club Brugge', 'Fenerbahçe Istanbul': 'Fenerbahce', 'Galatasaray Istanbul': 'Galatasaray', 'Schachtar Donezk': 'Shakhtar Donetsk', 'Slavia Prag': 'Slavia Prague', 'Sporting Lissabon': 'Sporting Lisbon', 'Viking Stavanger': 'Viking',
  'Benfica Lissabon': 'Benfica', 'Beşiktaş Istanbul': 'Besiktas', 'Celtic Glasgow': 'Celtic', 'Ferencváros Budapest': 'Ferencvaros', 'Hapoel Be’er Scheva': "Hapoel Be'er Sheva", 'Lech Posen': 'Lech Poznan', 'OFI Kreta': 'OFI Crete', 'Olympiakos Piräus': 'Olympiacos', 'Omonia Nikosia': 'Omonia Nicosia', 'RSC Anderlecht': 'Anderlecht', 'SCU Torreense': 'Torreense', 'Sparta Prag': 'Sparta Prague', 'Viktoria Pilsen': 'Viktoria Plzen',
  'FC Iberia 1999 Tiflis': 'Iberia 1999', 'FC Kopenhagen': 'FC Copenhagen', 'KAA Gent': 'Gent', 'Panathinaikos Athen': 'Panathinaikos', 'Qairat Almaty': 'Kairat Almaty', 'Roter Stern Belgrad': 'Red Star Belgrade', 'Sporting Braga': 'SC Braga', 'VV St. Truiden': 'Sint-Truiden', 'ZSKA Sofia': 'CSKA Sofia', 'Brann Bergen': 'SK Brann',
  'KK Roter Stern Belgrad': 'Crvena Zvezda', 'KK Partizan Belgrad': 'Partizan Belgrade', 'RK Partizan Belgrad': 'Partizan Belgrade', 'Olimpia Mailand': 'Olimpia Milano', 'Anadolu Efes Istanbul': 'Anadolu Efes', 'Panathinaikos Athen Basketball': 'Panathinaikos', 'Olympiakos Piräus Basketball': 'Olympiacos', 'CS Dinamo Bukarest': 'Dinamo Bucharest', 'HC Škoda Plzeň': 'Skoda Plzen',
};
const places = { München: 'Munich', Köln: 'Cologne', Nürnberg: 'Nuremberg', Wien: 'Vienna', Prag: 'Prague' };

/** Ohne Akzente, wie englische Medien oft schreiben */
export const fold = (t) => t.replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/ı/g, 'i').normalize('NFKD').replace(/\p{M}/gu, '');

export function english(name) {
  const women = / Frauen$/.test(name);
  const base = name.replace(/ Frauen$/, '');
  return clubs[base] ?? base.replace(/^1\. /, '').replace(/\p{L}+/gu, (w) => places[w] ?? w).replace(women ? / II$/ : /$^/, '');
}
