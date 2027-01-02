# Sportarten ergänzen

Es gibt zwei Bauformen. Alles andere (Startseite, Suche, Kopf, Tabs, News, Kalender-Abo) kommt von selbst.

| | Mit Vereinen und Tabelle | Ohne Vereine |
|---|---|---|
| Beispiel | Handball-Bundesliga | Formel 1 |
| Eintrag | `config/leagues.json` und `config/league-pages.json` (Auftritt und News, Pflicht), Vereine in `config/teams.mjs`, Logos in `config/logos.json` | `config/series.json` |
| Datenlauf | `scripts/update.mjs` | `scripts/series.mjs` mit einem Modul je Quelle in `scripts/providers/` |
| Ansicht | `src/views/Team.tsx` | `src/views/sport/` |
| Adresse | `#/<verein>/…` | `#/sport/<kürzel>/…` |

## Mit Vereinen

1. Neue Sportart: in `Sport` (`src/lib/types.ts`), `SPORT_NAMES` und `MINUTES` (`src/lib/sports.ts`), `pointsFor` (`src/lib/table.ts`), `teamMetrics` (`src/lib/metrics.ts`) und `CONTEXT` (`config/teams.mjs`) ergänzen.
2. Kürzel der Vereine sind über alle Sportarten eindeutig. Gibt es den Namen schon, endet das neue Kürzel auf die Sportart (`scm-handball`).
3. Ligen aus dem Ausland bekommen `abroad`, dann laufen ihre News in einer eigenen, langsameren Runde. `duel` stellt bei Punktgleichheit den direkten Vergleich vor die Tordifferenz (Spanien, Italien).
4. Namen, die für die News zu allgemein sind (Como, Brest, Nice), stehen in `config/teams.mjs` in der sechsten Spalte und dienen nur zum Zuordnen.
5. Tabelle mit einer zweiten Quelle vergleichen. Die Tabelle zählt nur Runden, die „Spieltag“ heißen. Europapokale mit Ligaphase gehen also, reine Pokalrunden und Gruppen zeigt die Ansicht für Turniere.
6. `cup: true` steht für einen Wettbewerb neben der Liga (Europapokale, Kürzel `short` für Spielzeilen). Die Spiele erscheinen beim Verein zusammen mit der Liga, im Tab Tabelle wechselt man den Wettbewerb, K.-o.-Runden zeigt `<Stages>`, sobald es welche gibt. Vereine ohne Liga in der App hängen direkt am Pokal. Die Prognose der Ligaphase ist an der Champions League 2025/26 geprüft (Fehler 0,115 statt 0,181 bei „Tabelle bleibt so“). Die Auslandsligen sind mit Ergebnissen von TheSportsDB an 2024/25 und 2025/26 geprüft (Fehler gegen „Tabelle bleibt so“): Premier League 0,045/0,071, La Liga 0,041/0,054, Serie A 0,055/0,071, Ligue 1 0,043/0,067, Eredivisie 0,034/0,037, dort also kaum besser. Nur für die Frauen-Bundesliga fehlen vollständige Vorsaisons, dort rechnet dasselbe Modell ohne eigenen Test.
7. Ein Pokal aus `config/series.json` mit `teams: club` erscheint von selbst auch bei den Vereinen, `index.json` nennt unter `cups` die Teilnehmer. Nicht doppelt als Liga eintragen.
8. TheSportsDB zählt Runden nach der Hauptrunde mit festen Nummern (125 Viertelfinale, 150 Halbfinale, 200 Finale, im Basketball 170 und 180 Play-in). Sie stehen als `finals` neben `rounds`. Spielt ein Wettbewerb in Gruppen, nennt `groups` die Abschnitte (`to`: letzter Spieltag). Heißen Runden anders, stehen sie in `named`, `regular` ersetzt das Wort „Spieltag“. Playoffs in Serien brauchen `series` (nötige Siege). Ligen mit Conferences bekommen `conferences` und `spots`, die Reihenfolge rechnet `src/lib/divisions.ts`.
9. Eine Liga einzeln laden, samt News für alle ihre Vereine: `ONLY=bbl npm run data`.
10. Eine Prognose gibt es nur mit `goals`, dafür muss `scripts/lib/forecast.mjs` die Sportart kennen. Je Liga mit Playoffs steht das Format in `playoffs`: `byes` und `wins` mit Neusetzung (DEL), `playin` mit festem Baum (Basketball), `europe` für die Europapokale (Setzliste seit 2024, echte Auslosungen gehen vor), bei `conferences` die Regeln von NFL oder NHL. Die K.-o.-Chancen der Champions League sind an 2024/25 und 2025/26 geprüft: nach der Ligaphase Viertelfinale 0,100 statt 0,118 bei gleich starken Vereinen, Titel 0,027 für beide, weil sich bei zwei Siegern kaum ein Unterschied messen lässt. Europa und Conference League rechnen gleich, ohne eigenen Test. Die NFL ist an 2022 bis 2025 geprüft (Division und Playoffs, Fehler 0,100 statt 0,158). Die NHL ist an 2024/25 und 2025/26 geprüft (0,105 statt 0,172), mit eigenen Werten in `MODEL`, weil die Liga enger beisammen ist. Die Basketball-Bundesliga an 2023/24 bis 2025/26 (0,066 statt 0,116). EuroLeague 2024/25 und 2025/26 0,075 statt 0,114. DEL2 0,140 statt 0,222, der Quelle fehlen dabei je Saison rund 100 Spiele. Halbfinale, Finale und Titel lassen sich kaum prüfen: NHL (drei Saisons) und EuroLeague (zwei) lagen dabei nicht besser als eine Simulation mit gleich starken Teams, NFL (vier) und Basketball-Bundesliga (eine) beim Halbfinale und Finale besser, beim Titel nicht.
11. `size` ist die Zahl der Vereine, für die `zones` und `goals` eingetragen sind. Ändert sie sich, rutschen die Plätze am Tabellenende mit. Frauenligen bekommen `women: true`, sonst landen gleichnamige Vereine bei den Männern. Wechselt das Kürzel bei OpenLigaDB jedes Jahr, steht `{season}` in `id`.
12. `placeholder` ist die Uhrzeit, die TheSportsDB vor der genauen Ansetzung einträgt (Regionalligen). Solche Spiele erscheinen ohne Uhrzeit. `scorers` ist ein Kürzel bei OpenLigaDB: Torschützen und Livestand kommen von dort, Termin und Ergebnis von TheSportsDB (`scripts/lib/scorers.mjs`).
13. Zweite Mannschaften für den Kader in `second` (`config/lookup.mjs`) eintragen, sonst bekommen sie den Kader der ersten.

## Ohne Vereine

Ein Modul exportiert `load(cfg, { previous, state, detail, now, max })` und gibt zurück:

- `events`: `{ id, season, name, place, start, end, sessions?, top?, cancelled?, minor?, level?, note?, big? }`, nach Beginn sortiert. Zeiten in UTC. Ohne `sessions` zählt nur der Tag, dann 12:00 UTC eintragen. `top` nennt die ersten drei, sobald das Ergebnis feststeht.
  Ist ein Termin genau ein Wettbewerb, steht er in `what` („Abfahrt Männer“), dazu `group` (Männer, Frauen, Mixed) für den Filter im Kalender.
  Eine Tour (`tour` im Eintrag nennt die Filter des Kalenders) hat je Termin eine Kategorie in `level` („ATP 500“) und eine Zeile in `note` („ATP 500, Hartplatz“). `big` markiert die großen Turniere: Nur sie stehen auf der Startseite und im Kalender-Abo, `subscribe` beschreibt das Abo.
- `rankings`: `{ name, season, lead?, date?, digits?, rows: [{ rank, name, sub?, points }] }`, die wichtigste zuerst. Mit `lead` stehen mehrere auf der ersten Seite.
- `details`: `Map` von Termin zu `{ parts: [{ name, rows: [{ pos, name, sub?, value? }] }], draw?, finals? }`, nur Geändertes. `draw` ist ein Turnierbaum mit Satzergebnissen (`scripts/lib/draw.mjs`), den `Draw.tsx` als Baum und als Liste zeigt
- Eine Prognose der Wertungen rechnet `scripts/lib/seriescast.mjs` für alle Sportarten, die dort in `MODEL` stehen. Sie braucht je Termin `what` und vollständige Ergebnislisten, ein Podest genügt nicht. `node scripts/backtest-series.mjs` prüft sie an früheren Saisons.
- `state`: was das Modul sich bis zum nächsten Lauf merkt

Termine behalten ihre `id`, sonst bricht das Kalender-Abo. Je Lauf nur laden, was fehlt: Der Datenlauf startet etwa alle 16 Minuten. Die Typen stehen in `src/lib/series.ts`.

Für Wikipedia gibt es `pages()` (`scripts/lib/wiki.mjs`, höchstens 10 Anfragen pro Minute, deshalb alle Artikel in einem Abruf und nur alle paar Stunden) und `tables()` (`scripts/lib/wikitable.mjs`).

## Einzelsportler

`scripts/athletes.mjs` läuft nach `series.mjs` und rechnet ohne weitere Abrufe aus Ergebnislisten, Turnierbäumen und Wertungen je Person eine Datei. Welche Sportarten dabei sind, steht in `FIELDS` (`src/lib/athletes.ts`), eine neue braucht dort einen Eintrag und in `scripts/lib/people.mjs` den Beruf bei Wikidata.

- **Kürzel** ist `<feld>--<name>`, etwa `atp--jannik-sinner`. Es liegt wie ein Verein in der gespeicherten Auswahl. PGA Tour und DP World Tour teilen sich das Feld `golf`.
- **Mannschaften und Länder** erkennt `isTeamwork()` am Namen der Wertung oder des Wettbewerbs, im Radsport fehlt ihnen das Land. Staffeln zählen für die Läufer.
- **Foto und Flagge** kommen aus Wikidata, gesucht über Name und Beruf. Bei zwei Treffern bleibt das Bild weg. Je Lauf höchstens vier Abfragen, `people.json` merkt sich das Ergebnis. Im Golf haben nur rund ein Drittel ein Bild.
- **News** sucht die App erst beim Öffnen der Seite, deutsch und englisch (`scripts/lib/athlete-news.mjs`).
- **Grenzen**: Meldelisten gibt es nicht. Als nächster Start gilt nur, was sicher ist (Turnierbaum, Formel 1, MotoGP), sonst steht dort das nächste große Turnier oder Rennen. Im Golf gibt es ganze Ergebnislisten nur für die Majors und die Players Championship, von allen anderen Turnieren nur den Sieger. Im Radsport zählen die ersten zehn. Ranglisten reichen im Tennis bis Platz 20, im Golf bis Platz 10. Darts fehlt, dort gibt es nur die Weltmeisterschaft.

## Turniere und Pokale

Ein Eintrag in `config/series.json` mit `cup: true` und einer der beiden Quellen. `own` ist das Team, das vorn steht, solange es noch spielt. Verfolgte Vereine gehen vor.

- `cup-openliga`: `id` ist das Kürzel bei OpenLigaDB, `teams` ist `club`, `nation` oder `player`. Ohne `season` gilt die laufende Saison. Livestände fragt die App selbst ab.
- `cup-wiki`: `article` ist der Artikel der deutschen Wikipedia, `stages` nennt die Abschnitte mit Gruppen, so wie ihre Überschriften heißen. `advance`: so viele kommen je Gruppe weiter. `carry`: Spiele gegen Teams aus derselben Vorrundengruppe zählen mit. `draw`: Gruppen stehen vor dem Spielplan in einer Übersicht. `section`: nur dieser Abschnitt des Artikels. Gelesen werden `Handballbox`, `Eishockeybox`, `Handballtabelle` und `Turnierplan8`. An Spieltagen schaut der Datenlauf jedes Mal nach, sonst alle sechs Stunden. Auskommentiertes im Artikel bleibt außen vor.

Die Ansicht rechnet alles aus den Spielen (`src/lib/cup.ts`): Runden erkennt sie am `roundName` („Gruppe A“, „Viertelfinale“, „Achtelfinale Hinspiele“), Hin- und Rückspiel werden ein Duell. `<Stages>` (`src/views/cup/Stages.tsx`) braucht nur `{ sport, teams, matches, stages? }` und passt damit auch auf Ligadateien. Den Baum zeichnet `<Tree>` (`src/ui/Tree.tsx`), auch den Playoffbaum der Prognose.

Flaggen liegen in `public/flags` (circle-flags, MIT), Ländernamen und Kürzel kennt `scripts/lib/country.mjs`.

Im nächsten Jahr: `article`, `season`, `start`, `end`, `place` und den Namen ändern.

## Quellen

Am 1. Januar 2027 mit echten Abrufen geprüft.

### Gut machbar

| Sport | Quelle | Umfang |
|---|---|---|
| Premier League, Eredivisie, Frauen-Bundesliga (eingebaut) | OpenLigaDB `pl`, `ere`, `ffb1` | Spielplan, Ergebnisse, Torschützen |
| Regionalligen Nord, Nordost, West, Südwest (eingebaut) | TheSportsDB 4695, 4749, 4746, 4747, Torschützen OpenLigaDB `rln`, `rlno` | Spielplan, Ergebnisse und genaue Zeiten. OpenLigaDB führt Nord und Nordost auch, aber seit November 2026 mit einer Uhrzeit je Spieltag und einzelnen falschen Ergebnissen. West und Südwest gibt es dort nicht, also ohne Torschützen. Tabellen gleich wie Wikipedia, drei Abweichungen liegen dort |
| Champions, Europa und Conference League (eingebaut) | OpenLigaDB `ucl`, `uel2026`, `uecl2026` | Ligaphase vollständig, dazu K.-o.-Runden, sobald eingetragen |
| Champions League der Frauen | OpenLigaDB `WCL` | Ligaphase vollständig, dazu K.-o.-Runden, sobald eingetragen |
| DFB-Pokal, Nations League, WM 2026 | OpenLigaDB `dfb`, `nla`, `wm26` | vollständig, `dfb` und `nla` eingebaut |
| Champions Hockey League (eingebaut) | OpenLigaDB `CHL` | vollständig, Tabelle 2026/27 gleich wie Wikipedia |
| La Liga, Serie A, Ligue 1 (eingebaut) | TheSportsDB 4335, 4332, 4334 | Spielplan und Ergebnisse, keine Torschützen |
| Basketball-Bundesliga (eingebaut) | TheSportsDB 4441 | Spielplan, Ergebnisse, Viertel. Bilanzen und Körbe stimmen mit der Wikipedia überein, in einem Spiel weicht ein Punkt ab. Bayern gegen Frankfurt (30. Spieltag) fehlt bei der Quelle |
| EuroLeague (eingebaut) | TheSportsDB 4546, Viertel und Verlängerung aus der englischen Wikipedia (`boxes`) | TheSportsDB fehlen viele Viertel, der Hinweis auf die Verlängerung und einzelne Spiele, ein Abruf alle sechs Stunden ergänzt sie. Körbe aus der Verlängerung zählen nicht in der Tabelle (`regulation`). Bilanzen aller 20 Teams stimmen. Das Viertelfinale ist eine Serie, der Rest einzelne Spiele (`series` je Runde). Die letzten beiden Runden stehen dort als abgesagt, die App zeigt sie ohne Uhrzeit |
| NFL (eingebaut) | TheSportsDB 4391, Saison als einzelnes Jahr (`oneYear`) | Spielplan, Ergebnisse, Viertel, Playoffs. Setzlisten beider Conferences stimmen am 1.1.2027 mit der Wikipedia überein, samt Regeln bei Gleichstand. Kein Kader: die deutsche Wikipedia führt keinen |
| NHL (eingebaut) | TheSportsDB 4380, Lücken aus der englischen Wikipedia (`gamelog`) | TheSportsDB nennt höchstens 50 Spiele je Woche. Die übrigen stehen in den Saisonartikeln der Teams, ein Abruf alle sechs Stunden, ohne Uhrzeit. Alle 32 Bilanzen stimmen. Die 1. Playoff-Runde fehlte 2026 bei der Quelle, im April prüfen |
| DEL2 (eingebaut) | TheSportsDB 4936 | Spielplan und Ergebnisse, Tabelle samt Verlängerungen gleich wie Wikipedia. Playoffs 2025/26 fehlen bei der Quelle, im März nachsehen |
| EHF Champions League (eingebaut) | TheSportsDB 4980 | Vorrunde mit Gruppen und Halbzeitständen, alle 72 Ergebnisse gleich wie Wikipedia. Die Hauptrunde war am 1. Januar 2027 noch nicht eingetragen |
| Darts-WM | OpenLigaDB `PDCDWM` | alle Begegnungen, eingebaut. Das Halbfinale fehlt, bis es jemand einträgt |
| Skispringen, Ski alpin, Biathlon | deutsche und englische Wikipedia | eingebaut, siehe unten |
| Tennis, ATP und WTA | deutsche Wikipedia, Ranglisten englisch | eingebaut, siehe unten |
| Golf, PGA Tour, DP World Tour, LPGA Tour | englische Wikipedia | eingebaut, siehe unten |
| MotoGP, Moto2, Moto3 | deutsche und englische Wikipedia | eingebaut, siehe unten |
| Radsport | Wikidata (CC0), Weltmeisterschaft deutsche Wikipedia | eingebaut, siehe unten |

### DFB-Pokal, Prognose

`scripts/lib/pokalcast.mjs` rechnet ab der Runde, deren Paarungen zwischen Vereinen der ersten drei Ligen vollständig feststehen. Grundlage sind Spielklasse und Stärke in der eigenen Liga (`leagues` in `config/series.json`). Geprüft an 254 Pokalspielen von 2013 bis 2025: Fehler 0,208, nur nach Spielklasse und Heimrecht 0,229. Für Nations League, Handball-WM, Eishockey-WM und Darts-WM gibt es keine Prognose: Vor dem Turnier fehlen Ergebnisse dieser Saison, und frühere Turniere reichen nicht zum Prüfen.

### Wintersport

`scripts/providers/wintersport.mjs` liest drei Artikel je Sportart plus die Weltmeisterschaft. Geprüft an 2026/27, 2025/26 und den Weltmeisterschaften 2025.

- **Kalender und Podest** stehen in den deutschen Saisonartikeln, Uhrzeiten nur bei Weltmeisterschaften.
- **Ganze Ergebnislisten** kommen aus Übersichten mit einer Spalte je Rennen: Biathlon und Skispringen der Frauen deutsch, Ski alpin englisch (Plätze aus Weltcuppunkten berechnet). Die Spalte wird über das Podest zugeordnet. Stimmt es nicht überein, bleibt es beim Podest. Alle Plätze und den ganzen Gesamtstand der Skispringer führt nur die polnische Wikipedia.
- **Wertungen**: Mehrere Artikel führen denselben Stand, der mit den meisten Punkten an der Spitze gilt.
- **Nicht benutzt**: Die Schnittstelle der IBU verlangt eine Anmeldung (401). Die FIS verbietet das Auslesen ihrer Website. Ihre [öffentliche Schnittstelle](https://www.fis-ski.com/inside-fis/document-library/fis-data-access-for-developers) ist für nichtkommerzielle Apps erlaubt und enthält den Kalender, aber keine Ergebnisse. Die Weitergabe der Daten ist nicht automatisch erlaubt, `robots.txt` sperrt alles. Vor einer Nutzung bei der FIS anfragen.

### Tennis und Golf

Geprüft an allen Turnieren von 2026. Beide zeigen das laufende und das vorige Jahr, ab November auch das nächste. Abruf alle sechs Stunden, während eines Turniers alle zwei. Ein Lauf lädt höchstens 50 Artikel, der Rest folgt im nächsten.

- **Tennis** (`scripts/providers/tennis.mjs`): Kalender und Sieger aus „ATP Tour 2027“ und „WTA Tour 2027“, Turnierbäume der Einzel aus den Turnierartikeln. Ist ein Artikel im Kalender noch nicht verlinkt, wird sein Name aus dem Vorjahr abgeleitet. Widerspricht das Finale dem Sieger im Kalender, bleibt der Baum weg. Doppel, Mixed und Qualifikation werden übergangen. Uhrzeiten und Livestände gibt es nicht. 2026 fehlen die Bäume von Delray Beach (ATP), Seoul und Peking (WTA).
- **Ranglisten im Tennis** kommen aus „Current tennis rankings“ (englisch), die deutschen Namen aus den Sprachlinks.
- **Prognose im Tennis** (`src/lib/drawodds.ts`): Chancen auf Finale und Titel allein aus der Setzliste, rechnet die App selbst. Geprüft an 110 Turnieren 2026: Der spätere Sieger bekam im Mittel 7 % (ATP) und 5 % (WTA), bei gleichen Chancen für alle wären es 2 %. Eine Wertung aus den Ergebnissen der Saison (Elo) war nicht besser. Im Golf fehlen dafür Teilnehmerlisten und vollständige Ergebnisse.
- **Golf** (`scripts/providers/golf.mjs`): Kalender und Sieger aus „2027 PGA Tour“, „2027 European Tour“ und „2027 LPGA Tour“. Ergebnislisten mit allen Runden gibt es für die Majors und die Players Championship, bei vier Majors der Frauen nur die Spitze. Während einer Runde steht dort nichts Verlässliches, also kein Leaderboard live. Die Weltrangliste nennt zehn Plätze.

### MotoGP

`scripts/providers/motogp.mjs`, geprüft an 2026 und 2027.

- **Kalender, Podest, Wertungen und alle Plätze** stehen im deutschen Artikel „Motorrad-Weltmeisterschaft 2027“, auch für Moto2 und Moto3. In der Fahrerwertung ist der Platz im Sprint hochgestellt.
- **Zeiten** kommen aus den englischen Artikeln der einzelnen Rennen und gelten nur, wenn das Podest übereinstimmt. Für Rennen und Sprint der MotoGP waren 2026 alle da, bei Moto2 und Moto3 etwa die Hälfte. Danach wird zwei Wochen lang gesucht.
- **Beginnzeiten** kommen von TheSportsDB (4407), ab drei Wochen vorher. Mitternacht heißt dort: noch offen. Für Moto2 und Moto3 gibt es keine.
- **Nicht benutzt**: die Schnittstelle hinter motogp.com. Die Nutzungsbedingungen verbieten das Kopieren und Weitergeben der Inhalte. Livestände gibt es deshalb nicht.

### Radsport

`scripts/providers/radsport.mjs` fragt Wikidata mit SPARQL ab, das zählt nicht zu den 10 Anfragen der Wikipedia. Die Podestplätze aller 36 Rennen der WorldTour der Männer 2026 stimmen mit der englischen Wikipedia überein.

- **Umfang**: WorldTour der Männer und Frauen, dazu die Rennreihen aus `extra` (Deutschland Tour) und die Weltmeisterschaft der Elite. Je Rennen und Etappe die ersten zehn, bei Rundfahrten alle Wertungen.
- **Während einer Rundfahrt** gilt der Stand nach der letzten Etappe, er steht dann auch vorn unter Wertung.
- **WorldTour-Siege** zählt die App selbst: Eintagesrennen, Etappen und Gesamtwertungen. Mannschaftszeitfahren zählen nicht.
- **Was fehlt**: Uhrzeiten und Livestände. Ergebnisse trägt jemand von Hand ein, meist am selben Abend. Einzelne kleine Rennen der Frauen bleiben leer.
- **Nicht benutzt**: ProCyclingStats (Inhalte vorbehalten) und die UCI-Weltrangliste, die in der Wikipedia seit August 2026 nicht mehr gepflegt ist.

### Mit Lücken

| Sport | Quelle | Was fehlt |
|---|---|---|
| Handball-WM und Eishockey-WM 2027 | deutsche Wikipedia | eingebaut, aber von Hand gepflegt: keine Livestände, Ergebnisse einige Minuten nach Schluss |

### Nicht machbar

| Was | Warum |
|---|---|
| NHL aus erster Hand | Bedingungen verbieten automatische Abrufe und eigene Datenbanken |
| NBA | TheSportsDB liefert ohne Bezahlung keine Spieltage |
| ESPN, ATP | sperren automatische Abrufe |
| Livestände außerhalb von OpenLigaDB, Live-Daten der Formel 1 | nur gegen Bezahlung |
| DEL2 und Oberliga bei OpenLigaDB | seit Oktober 2026 nicht mehr gepflegt |
| Jolpica (Formel 1) | `robots.txt` sperrt die Schnittstelle für Bots, OpenF1 reicht |

TheSportsDB nennt den freien Zugang „zum Entwickeln und Testen“. Eine App im App Store braucht einen Bezahlplan. OpenF1 (CC BY-NC-SA 4.0) erlaubt nur nichtkommerzielle Nutzung.
