# Sportarten ergänzen

Es gibt zwei Bauformen. Alles andere (Startseite, Suche, Kopf, Tabs, News, Kalender-Abo) kommt von selbst.

| | Mit Vereinen und Tabelle | Ohne Vereine |
|---|---|---|
| Beispiel | Handball-Bundesliga | Formel 1 |
| Eintrag | `config/leagues.json`, Vereine in `config/teams.mjs`, Logos in `config/logos.json` | `config/series.json` |
| Datenlauf | `scripts/update.mjs` | `scripts/series.mjs` mit einem Modul je Quelle in `scripts/providers/` |
| Ansicht | `src/views/Team.tsx` | `src/views/sport/` |
| Adresse | `#/<verein>/…` | `#/sport/<kürzel>/…` |

## Mit Vereinen

1. Neue Sportart: in `Sport` (`src/lib/types.ts`), `SPORT_NAMES` und `MINUTES` (`src/lib/sports.ts`), `pointsFor` (`src/lib/table.ts`), `teamMetrics` (`src/lib/metrics.ts`) und `CONTEXT` (`config/teams.mjs`) ergänzen.
2. Kürzel der Vereine sind über alle Sportarten eindeutig. Gibt es den Namen schon, endet das neue Kürzel auf die Sportart (`scm-handball`).
3. Ligen aus dem Ausland bekommen `abroad`, dann laufen ihre News in einer eigenen, langsameren Runde. `duel` stellt bei Punktgleichheit den direkten Vergleich vor die Tordifferenz (Spanien, Italien).
4. Namen, die für die News zu allgemein sind (Como, Brest, Nice), stehen in `config/teams.mjs` in der sechsten Spalte und dienen nur zum Zuordnen.
5. Tabelle mit einer zweiten Quelle vergleichen. Die Tabelle zählt nur Runden, die „Spieltag“ heißen. Europapokale mit Ligaphase gehen also, reine Pokalrunden und Gruppen zeigt die Ansicht für Turniere.
6. `cup: true` steht für einen Wettbewerb neben der Liga (Europapokale, Kürzel `short` für Spielzeilen). Die Spiele erscheinen beim Verein zusammen mit der Liga, im Tab Tabelle wechselt man den Wettbewerb, K.-o.-Runden zeigt `<Stages>`, sobald es welche gibt. Vereine ohne Liga in der App hängen direkt am Pokal. Die Prognose der Ligaphase ist an der Champions League 2025/26 geprüft (Fehler 0,115 statt 0,181 bei „Tabelle bleibt so“). Für Premier League, Eredivisie und Frauen-Bundesliga fehlen vollständige Vorsaisons zum Prüfen, dort rechnet dasselbe Fußballmodell ohne eigenen Test.
7. Ein Pokal aus `config/series.json` mit `teams: club` erscheint von selbst auch bei den Vereinen, `index.json` nennt unter `cups` die Teilnehmer. Nicht doppelt als Liga eintragen.
8. Eine Prognose gibt es nur mit `goals`, dafür muss `scripts/lib/forecast.mjs` die Sportart kennen.

## Ohne Vereine

Ein Modul exportiert `load(cfg, { previous, state, detail, now, max })` und gibt zurück:

- `events`: `{ id, season, name, place, start, end, sessions?, top?, cancelled?, minor? }`, nach Beginn sortiert. Zeiten in UTC. Ohne `sessions` zählt nur der Tag, dann 12:00 UTC eintragen. `top` nennt die ersten drei, sobald das Ergebnis feststeht.
- `rankings`: `{ name, season, rows: [{ rank, name, sub?, points }] }`, die wichtigste zuerst
- `details`: `Map` von Termin zu `{ parts: [{ name, rows: [{ pos, name, sub?, value? }] }] }`, nur Geändertes
- `state`: was das Modul sich bis zum nächsten Lauf merkt

Termine behalten ihre `id`, sonst bricht das Kalender-Abo. Je Lauf nur laden, was fehlt: Der Datenlauf startet etwa alle 16 Minuten. Die Typen stehen in `src/lib/series.ts`.

Für Wikipedia gibt es `pages()` (`scripts/lib/wiki.mjs`, höchstens 10 Anfragen pro Minute, deshalb alle Artikel in einem Abruf und nur alle paar Stunden) und `tables()` (`scripts/lib/wikitable.mjs`).

Kennt eine Sportart Begegnungen statt Plätze (Tennis, Darts), bekommt `parts` dafür `matches` und `Event.tsx` eine Zeile je Begegnung.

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
| Regionalliga Nord und Nordost | OpenLigaDB `rln`, `rlno` | Spielplan, Ergebnisse, Torschützen |
| Champions, Europa und Conference League (eingebaut) | OpenLigaDB `ucl`, `uel2026`, `uecl2026` | Ligaphase vollständig, dazu K.-o.-Runden, sobald eingetragen |
| Champions League der Frauen | OpenLigaDB `WCL` | Ligaphase vollständig, dazu K.-o.-Runden, sobald eingetragen |
| DFB-Pokal, Nations League, WM 2026 | OpenLigaDB `dfb`, `nla`, `wm26` | vollständig, `dfb` und `nla` eingebaut |
| Champions Hockey League | OpenLigaDB `CHL` | vollständig |
| La Liga, Serie A, Ligue 1 (eingebaut) | TheSportsDB 4335, 4332, 4334 | Spielplan und Ergebnisse, keine Torschützen |
| Basketball-Bundesliga, DEL2, EHF Champions League | TheSportsDB 4441, 4936, 4980 | Spieltage gefüllt, Vollständigkeit vor dem Einbau prüfen |
| Darts-WM | OpenLigaDB `PDCDWM` | alle Begegnungen, eingebaut. Das Halbfinale fehlt, bis es jemand einträgt |
| Skispringen, Ski alpin, Biathlon | deutsche Wikipedia, „… 2026/27“ | Kalender, Sieger und Podest, Wertungen |
| MotoGP | deutsche Wikipedia, „Motorrad-Weltmeisterschaft 2027“ | Kalender, Podest |

### Mit Lücken

| Sport | Quelle | Was fehlt |
|---|---|---|
| Tennis, ATP und WTA | deutsche Wikipedia, „ATP Tour 2027“ | Kalender, Sieger und Finale ja, einzelne Begegnungen und Uhrzeiten nein |
| Golf | englische Wikipedia, „2027 PGA Tour“, „2027 European Tour“ | Kalender und Sieger ja, kein Leaderboard |
| Radsport | deutsche Wikipedia, „UCI WorldTour 2027“ | Kalender und Sieger ja, Etappen nur in eigenen Artikeln |
| NFL, NHL | TheSportsDB 4391, 4380, je Woche | Conferences und Divisions, sehr viele Spiele, drosselt |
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
