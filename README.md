# SportReader

Tabellen, Spielplan, News und Statistiken zu den eigenen Vereinen. Voreingestellt sind der TSV 1860 München und die Augsburger Panther. Auf der Startseite lassen sich Vereine hinzufügen, entfernen und als Link teilen.

**App öffnen: https://chrmx60.github.io/SportReader/**

Auf dem iPhone: Seite in Safari öffnen, Teilen, „Zum Home-Bildschirm“.

## Aufbau

- **App**: Preact und Vite, statisch auf GitHub Pages. Kein Server, kein Konto, kein Tracking.
- **Daten**: `scripts/update.mjs` läuft etwa alle 15 bis 20 Minuten als GitHub Action und legt JSON auf dem Zweig `data` ab. Weil GitHub Zeitpläne unzuverlässig startet, wartet `takt.yml` nach jedem Lauf (Umgebung `takt`, Wait timer 15 Minuten) und startet den nächsten. Fällt eine Quelle aus, bleibt der letzte Stand.
- **Aktualität**: Scheitert ein Glied der Kette, stößt `wecker.yml` sie wieder an. `wache.yml` prüft sie unabhängig davon alle 15 Minuten. `scripts/health.mjs` prüft nach jedem Lauf das Alter aller Daten, schreibt es nach `health.json` (`problems`: veraltet, `chores`: von Hand nachzutragen) und öffnet bei Dauerproblemen das Issue „Daten veraltet“, das sich von selbst schließt.
- **Saisonwechsel**: Ab Juli sucht der Datenlauf die neue Saison, die alte bleibt bis zum vollständigen Spielplan stehen (`scripts/lib/season.mjs`). Aufsteiger ordnet `scripts/lib/clubs.mjs` zu, unbekannte kommen mit Logo, Farben und Kanälen dazu. `clubs.json` merkt sich jeden Verein. Wer in keiner Liga der App mehr spielt, bleibt mit News und Kalender erhalten (`former` in `index.json`).
- **Sportarten ohne Vereine**: `scripts/series.mjs` lädt Termine, Ergebnisse und Wertungen, etwa der Formel 1. Anleitung für weitere Sportarten: [docs/sportarten.md](docs/sportarten.md).
- **Einzelsportler**: `scripts/athletes.mjs` macht daraus Seiten für rund 2.600 Sportler, etwa Jannik Sinner oder Max Verstappen. Sie lassen sich wie Vereine verfolgen.
- **Nachschlagen**: `scripts/lookup.mjs` liest einmal pro Woche Kader und Karrieren aus der Wikipedia. Artikeltexte, Ligen und Vereine von außerhalb fragt die App beim Öffnen direkt ab.
- **Links in DuckDuckGo**: Auf iPhone und iPad lässt sich unten auf der Startseite wählen, dass Links in DuckDuckGo öffnen (`src/lib/browser.ts`, je Gerät, Standard ist normal).
- **News sofort**: Ziehen in den News fragt die Quellen über eine Zwischenstelle ab (`worker/`, Cloudflare, kostenlos). Sie ruft nur Adressen aus `sources/<kürzel>.json` ab, jede für alle Nutzer zusammen höchstens einmal pro Minute. Ihre Adresse steht in `src/lib/live-news.ts`. Ohne sie fragt die App nur die Medien ab, die das direkt erlauben.
- **Mitteilungen**: Tore, Endergebnisse und News zu den eigenen Vereinen kommen als Web Push aufs Gerät, auf dem iPhone nur in der App auf dem Home-Bildschirm. Verschickt werden sie von `worker/push/` (Cloudflare, kostenlos, jede Minute ein Durchgang). Spielplan, Endstände und News stehen in `push.json` vom Datenlauf (`scripts/lib/push.mjs`). Laufende Spiele fragt der Dienst selbst ab: bei OpenLigaDB jede Minute mit Toren, bei TheSportsDB alle zwei Minuten über den Spieltag (`eventsround.php`), ohne Schützen. Ob dort eine Liga laufend gepflegt wird, ist unterschiedlich, das Spielende kommt oft spät. Die Livescore-Schnittstelle verkauft TheSportsDB im Abo, sie wird nicht benutzt. Von 22 bis 7 Uhr kommen keine News. Gespeichert werden je Gerät nur die Push-Adresse und die Auswahl. Zustand: `GET /status`.
- **Live**: Läuft ein Spiel, fragt die App jede Minute direkt nach, bei OpenLigaDB je Spiel, bei TheSportsDB im Fußball je Spieltag (`eventsround.php`). Daraus entsteht die Livetabelle (`ifOver()` in `src/lib/table.ts`). In Basketball, Handball und den Ligen aus Übersee gibt es keine Zwischenstände, dort sind nur die spielenden Teams markiert.
- **Tabellen** rechnet die App aus den Ergebnissen (`src/lib/table.ts`). Punktabzüge stehen in `config/leagues.json`.
- **Prognose**: `scripts/lib/forecast.mjs` schätzt die Stärke jedes Vereins aus den Ergebnissen der laufenden Saison, in der DEL auch aus Schüssen, und spielt den Rest der Saison 10.000-mal durch, in der NFL 2.000-mal. Ziele je Liga stehen als `goals` in `config/leagues.json`, das Format der Playoffs als `playoffs`. Laufende Serien zählen mit. Den Playoffbaum setzt die App selbst zusammen (`src/lib/bracket.ts`), die Chancen je Paarung liefert der Datenlauf. Mehr braucht eine neue Liga nicht, eine neue Sportart nur einen Eintrag in `MODEL`. `npm run backtest` prüft das Verfahren an früheren Saisons. Weltcups rechnet `scripts/lib/worldcup.mjs`, `node scripts/backtest-series.mjs` prüft sie.
- **Kalender-Abo**: Der Datenlauf schreibt je Verein `kalender/<verein>.ics` auf den Zweig `data`. Ändert sich der Spielplan, veröffentlicht er die App neu, denn nur GitHub Pages liefert die Dateien mit dem richtigen Typ aus.
- **Adressen**: `#/` Startseite, `#/<verein>/<bereich>`, `#/sport/<kürzel>/<bereich>`, `#/<verein>/kader`, `#/<verein>/spieler/<id>`, `#/sportart/<name>`, `#/liga/<kürzel>/<bereich>`, `#/spieler/<id>`, `#/fakten/<id>`, `#/sportler/<kürzel>` (`src/router.ts`).
- **Logos**: Dateinamen in `config/logos.json`, geladen von TheSportsDB. Sie gehören den Vereinen.
- **Gestaltung**: Regeln in [DESIGN.md](DESIGN.md).

## Quellen

| Inhalt | Quelle |
|---|---|
| PENNY DEL, 1. bis 3. Liga, DFB-Pokal, Nations League, Darts-WM, Champions Hockey League | [OpenLigaDB](https://www.openligadb.de), ODbL 1.0 |
| Alle fünf Regionalligen, Bundesliga Österreich, Handball-Bundesliga, Basketball-Bundesliga, DEL2, EHF Champions League, NFL, NHL und EuroLeague (Lücken aus der Wikipedia) | [TheSportsDB](https://www.thesportsdb.com) |
| Handball-WM, Eishockey-WM | [Wikipedia](https://de.wikipedia.org), CC BY-SA 4.0 |
| Flaggen | [circle-flags](https://github.com/HatScripts/circle-flags), MIT |
| Formel 1 | [OpenF1](https://openf1.org), CC BY-NC-SA 4.0 |
| MotoGP, Skispringen, Ski alpin, Biathlon, Tennis, Golf | [Wikipedia](https://de.wikipedia.org), CC BY-SA 4.0 |
| Radsport | [Wikidata](https://www.wikidata.org), CC0 |
| Artikel | Bing News mit deutschen und englischen Suchbegriffen je Verein, Liga und Sportart (`config/english.mjs`, `config/news-en.json`, Sportler: `scripts/lib/athlete-news.mjs`), dazu Feeds von dieblaue24, sechzger.de, kicker, Süddeutsche, Augsburger Allgemeine, Presse Augsburg, DAZ, Radio Augsburg, Sportschau |
| Statistiken der DEL | [PENNY DEL](https://www.penny-del.org/statistik), daraus berechnet |
| Kader, Spielerprofile, Vereins- und Ligafakten | [Wikipedia](https://de.wikipedia.org), CC BY-SA 4.0, und [Wikidata](https://www.wikidata.org), CC0 |
| Videos | YouTube-Kanäle der Vereine |

Instagram, Facebook, X und TikTok geben Beiträge nicht frei zugänglich heraus. Die App verlinkt dort die offiziellen Kanäle.

Bei 1860 kommen Vorverein, Vertrag und Einsätze aus den Saisonartikeln der [englischen Wikipedia](https://en.wikipedia.org), CC BY-SA 4.0, Fotos von [Wikimedia Commons](https://commons.wikimedia.org) (`seasons` in `config/lookup.mjs`).

Transfermarkt und Eliteprospects verbieten automatische Abrufe in ihren Bedingungen. Die Profile verlinken dorthin, übernommen wird nichts. Auch DFB-Datencenter, FuPa und 1860muenchen.com erlauben die Übernahme nicht (geprüft am 2.1.2027).

## Verein oder Quelle ergänzen

Vereine, Farben, Nachrichtenquellen und Kanäle stehen in `config/teams.mjs`, Ligen in `config/leagues.json` (Logo, Farbe, Kanäle und News-Suche dazu in `config/league-pages.json`), Sportarten ohne Vereine in `config/series.json`.

## Entwicklung

```sh
npm install
npm run data   # Daten nach public/data laden
npm run stats  # Statistiken der DEL, Format in docs/statistik-daten.md
npm run series # Formel 1, Turniere und andere Sportarten ohne Vereine
npm run athletes # Seiten der Einzelsportler, nach series
npm run lookup # Kader und Karrieren, dauert rund 10 Minuten
npm run dev
npm test
```

Den Dienst für Mitteilungen bündeln, das Ergebnis als `index.js` zu Cloudflare hochladen (`sportreader-push`, Durable Object `Push` als `PUSH`, Zeitplan `* * * * *`). Die Migration `v1` ist schon gelaufen, später nur noch den Inhalt ersetzen (`PUT …/scripts/sportreader-push/content`), sonst gehen die Anmeldungen verloren:

```sh
npx rolldown worker/push/index.js --format esm --external cloudflare:workers --minify --file push.js
```
