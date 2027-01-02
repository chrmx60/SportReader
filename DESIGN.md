# Design-Regelwerk

Maßstab ist eine gute iOS-App: Der Inhalt steht vorn, die Oberfläche tritt zurück. Jede Regel hier ist prüfbar. Wer davon abweicht, begründet es im Commit.

## 1. Grundsätze

1. **Inhalt ist die Gestaltung.** Ergebnis, Platz, Anstoßzeit und Schlagzeile tragen die Seite. Nichts wird hinzugefügt, nur weil eine Fläche leer ist.
2. **Plattform vor Eigenbau.** Tabbar, Segmente, Listen und Sheets verhalten sich wie auf iOS.
3. **Ehrliche Daten.** Keine Platzhalterzahlen, keine erfundenen Live-Anzeigen. Fehlt ein Wert, bleibt die Stelle leer; fehlt eine ganze Ansicht, steht dort ein kurzer Satz.
4. **Weglassen.** Jede Ansicht beantwortet eine Frage. Was niemand vermissen würde, kommt weg.

## 2. Schrift

- Systemschrift, keine Webfonts. Auf Apple-Geräten ist das San Francisco, und die Größe folgt der Textgröße aus den iOS-Einstellungen.
- Nur diese Stufen (Größe/Zeile in pt): Large Title 34/41 fett, Vereinsname 24 bis 26 fett, Title 2 22/28 fett, Title 3 20/25 halbfett, Headline 17/22 halbfett, Body 17/22, Subhead 15/20, Footnote 13/18, Caption 11/13.
- Nichts unter 11 pt. Zahlen in Tabellen und Ergebnissen immer mit gleicher Ziffernbreite.
- Hierarchie entsteht durch Größe und Gewicht, nicht durch Farbe, Versalien oder Sperrung.

## 3. Farbe

- Hintergrund Weiß oder Schwarz, Text in zwei Stufen, eine Akzentfarbe für Bedienbares.
- **Die Vereinsfarbe ist der Auftritt des Vereins.** Sie füllt genau zwei Flächen: den Kopf des Vereins und das große Spiel auf der Startseite. Dort stehen beide Vereinsfarben nebeneinander, mit harter Kante. Sind sie zu ähnlich, nimmt der Gegner seine zweite Farbe oder Grau (`duelColors()`). Immer einfarbig, nie als Verlauf oder Randstreifen. `clubStyle()` wählt lesbare Schrift dazu.
- **Ligen, Turniere und Sport ohne Vereine sind neutral:** grauer Kopf, blauer Akzent. So ist sofort klar, ob man im Verein oder in der Liga ist.
- Im Verein ist die Vereinsfarbe zugleich der Akzent, in der Helligkeit an Hell und Dunkel angepasst.
- **Logos** stehen immer über `<Logo>`: unverzerrt, auf Farbe und im Dunkeln in einer hellen Scheibe.
- **Live** ist eine gefüllte Kapsel in umgekehrten Farben (`<Live>`), keine andere Statusangabe ist eine gefüllte Kapsel. Damit hebt es sich von Ergebnis, Link und Vereinsfarbe ab, auch ohne Farbsehen. In Tabellen steht in der Kapsel der Spielstand aus Sicht des Teams (`<Playing>`), ohne bekannten Stand „Live“. Ein Tipp führt zum Spiel. In der Pause steht statt „Live“ größer „2. Pause“ in der Kapsel und darunter, wann es ungefähr weitergeht (`<State>`), ebenso oben im Ticker.
- Grün und Rot stehen nur für Sieg und Niederlage und tragen immer einen Buchstaben (S, U, N). Auf Vereinsfarbe steht nur der Buchstabe.
- Der Verlierer einer Begegnung steht in Grau, in der Liga wie im Pokal.
- Textkontrast mindestens 4,5:1, in hell und dunkel getrennt geprüft.
- Stehen zwei Teams nebeneinander, trägt der Verein der Ansicht die Vereinsfarbe und der Gegner Grau. So bleibt Rot gegen Rot unterscheidbar.

## 4. Raum und Form

- Raster 4 pt, Seitenrand 20 pt, 36 pt zwischen Abschnitten.
- Listen laufen auf der Seite, getrennt durch Haarlinien. Eine Zeile hat höchstens zwei Textstufen.
- Keine Fläche in einer Fläche. Keine Schatten auf Inhalten.
- Tippflächen mindestens 44 × 44 pt.
- Transluzentes Material nur für die Tabbar und das Suchfeld.
- Tabellen haben Zeilen von 45 pt, damit fast eine ganze Liga auf den Schirm passt.

## 5. Navigation

- **Startseite** von oben: Titelzeile, Favoriten, das große Spiel, weitere Spiele von heute, Favoriten mit letztem und nächstem Termin, News zum Wischen. Nichts steht doppelt da (`agenda()` in `src/lib/today.ts`). Das große Spiel ist das laufende, sonst das nächste von heute, sonst das von heute, sonst das nächste überhaupt.
- **Titelzeile** (`<Strip>`): „Heute“ und die Sportarten in großer Schrift zum Wischen, die der Favoriten zuerst. Eine Sportart listet ihre Wettbewerbe unter derselben Zeile. Gibt es nur einen, öffnet er sich direkt.
- **Favoriten** sind runde Logos, das Plus öffnet die Suche. „Bearbeiten“ öffnet ein Sheet zum Ordnen und Entfernen, die Glocke daneben die Mitteilungen: ein Knopf zum Einschalten, danach Schalter für Tore, Endergebnisse, News und je Verein. Name, Adresse und Bild kommen für alles, dem man folgen kann, aus `useFavorites()`.
- **Wechseln:** Der Name in der Leiste ist antippbar und führt direkt zu den anderen Favoriten und zu den Wettbewerben des Vereins.
- **Liga** (`#/liga/…`) sieht aus wie ein Verein und lässt sich ebenso zu den Favoriten nehmen: grauer Kopf, Aktuell, Spiele, Tabelle, News und Statistik. „Aktuell“ zeigt laufende Spiele, die nächsten und die letzten vier, die ersten fünf der Tabelle und drei Schlagzeilen. Favoriten sind in der Tabelle markiert und stehen bei gleicher Anstoßzeit vorn. „Spiele“ beginnt mit dem Spieltag, der zeitlich am nächsten liegt. Ein Spiel öffnet sich beim Favoriten, sonst beim Heimteam.
- Fünf Tabs nur im Verein, Symbol und ein Wort. Tabs zählen nicht als Schritt: „Zurück“ führt von einem Tab zur Ansicht davor, meist zur Startseite.
- Nur „Aktuell“ hat den großen Kopf. Beim Verein steht darin das wichtigste Spiel in der Vereinsfarbe, sonst Name und Logo. Alle anderen Tabs und Unterseiten beginnen mit der schmalen Leiste und direkt mit dem Inhalt.
- **Unterseiten** (Kader, Spieler, Spiel) bleiben im Verein: gleiche Leiste, gleiche Farbe, Tabs sichtbar, der Tab, aus dem man kam, bleibt markiert. Sie haben eine eigene Adresse (`#/<verein>/…`) und einen Titel mit 28 pt. „Zurück“ führt eine Ebene hoch an dieselbe Stelle, ein Tipp auf einen Tab verlässt die Unterseite.
- **Seite oder Sheet:** Was man teilen, weiter antippen oder von mehreren Orten erreichen kann, ist eine Unterseite. Ein Sheet ist für Auswahl, Hinweis und einzelnen Wert.
- Listen mit mehr als zwei Einstellungen: Umfang und Wert bleiben sichtbar, der Rest liegt hinter dem Filtersymbol. Gesetzte Filter stehen als Text daneben.
- **Sport ohne Vereine** (Formel 1, MotoGP, Radsport, Wintersport, Tennis, Golf) sieht aus wie ein Verein: gleiche Zeile auf der Startseite, gleicher Kopf, gleiche Tabbar (`<Frame>`), mit Aktuell, Kalender, Wertung und News. Ein Rennen oder Turnier ist eine Unterseite wie ein Spiel. Wo ein Termin genau ein Wettbewerb ist, zeigt „Aktuell“ die nächsten vier und die letzten vier. Bei Tennis und Golf zeigt die Startseite nur die großen Turniere. Ein Tennisturnier hat zwei Ansichten: Turnierbaum und Begegnungen. Ohne Logo steht ein Symbol (`icon`) in der hellen Scheibe. Jeder sieht nur, was er zu den Favoriten nimmt.
- **Turniere** (`cup`) sehen ebenso aus, mit Aktuell, Spiele, Turnier und News. Der Turnierbaum beginnt spätestens mit dem Achtelfinale und zeigt je nach Platz Logo, Kürzel oder Namen. Ein Duell führt zum Spiel. Was noch offen ist, bleibt leer oder nennt den Gruppenplatz.
- **Einzelsportler** (`#/sportler/…`) haben eine neutrale Seite ohne Kopf und Tabs: Foto und Name, darunter Nächstes, Wertungen, Ergebnisse, Saison und News, daneben der Steckbrief. Im Tennis stehen die letzten Spiele davor. Auf der Startseite sind sie ein rundes Foto (`<Face>`, sonst die Flagge) und eine Zeile. Ob jemand startet, steht nur da, wenn es sicher ist. Namen in Wertungen und Ergebnislisten führen dorthin (`<PersonRow>`).
- **Livetabelle:** Läuft ein Spiel mit bekanntem Stand, beginnt die Tabelle mit der Ansicht „Live“, gerechnet, als wäre jetzt Schluss (`ifOver()`). „Gesamt“ bleibt die echte Tabelle. Gruppen in Turnieren rechnen immer live.
- **Suche** ist das Feld unten auf der Startseite, sonst nirgends. Beim Antippen rückt es nach oben, damit die Tastatur es nicht verdeckt, die Treffer ersetzen den Inhalt, „Abbrechen“ führt zurück. Der beste Treffer beantwortet die Frage gleich selbst: Platz, nächstes und letztes Spiel. Alle anderen Vereine zeigen Platz und Liga. Ohne Eingabe stehen dort die letzten fünf geöffneten Treffer.
- **News** mit Bild, wenn der Feed eins mitgibt: die neueste groß (`<NewsCard lead>`), die übrigen klein rechts. Ohne Bild bleibt es Text, ohne Platzhalter.
- **Ziehen am oberen Rand** lädt in jeder Ansicht neu (`<Pull>`). Nur dabei steht da, wie alt die Daten sind, denn Ziehen holt den letzten Datenlauf und laufende Spiele, nicht mehr.
- Zwei bis drei gleichrangige Ansichten: `Segments`. Filter und Nebensachen: `Menu`.
- „Fertig“ schließt ein Sheet, ebenso Ziehen nach unten.

## 6. Bewegung

- Nur als Antwort auf eine Handlung, höchstens 420 ms, Federkurve `--spring`. Das runde Logo wächst zum Kopf des Vereins, Druck gibt leicht nach. Nichts blendet beim Scrollen ein.
- Unterseiten schieben sich von rechts herein und dorthin zurück.
- „Bewegung reduzieren“ schaltet alles ab.

## 7. Sprache

- Kurz, deutsch, aus Fansicht verständlich. „Nächstes Spiel“, nicht „Upcoming Match“.
- Zeiten so, wie man sie sagt: Heute, Morgen, Sa. 2. Jan.
- **Keine Erklärtexte.** Wie etwas berechnet wird, woher es kommt oder wann es geladen wurde, steht nicht da. Ist es wirklich wichtig und nicht offensichtlich (Punktabzug, Auf- und Abstieg), kommt es hinter `<Info>`, höchstens eines pro Abschnitt.
- **Laden:** Bekanntes steht sofort da, aus dem Speicher des Geräts. Sonst halten ruhige Flächen in der späteren Größe den Platz. Erst nach einer halben Sekunde erscheint „Lädt …“. Nie der leere Zustand, solange noch geladen wird.
- Fehler nennen Ursache und nächsten Schritt.

## 8. Das kommt nicht vor

| Muster | Stattdessen |
|---|---|
| Verläufe, Lila/Indigo, Leuchteffekte | Weiß, Schwarz, Vereinsfarbe |
| Raster aus gleichen Kacheln mit Icon, Zahl und Label | Liste mit Zeilen |
| Alles in abgerundeten Kästen, Kästen in Kästen | Haarlinien und Abstand |
| Farbiger Streifen am linken Rand | nichts |
| Pillen, Badges und Punkte ohne Information, auch um Sportarten | weglassen |
| Kleine gesperrte Versalien über Überschriften | eine Überschrift |
| Emojis oder Funkelsterne als Icons | ein Iconsatz, eine Strichstärke |
| Einblenden beim Scrollen, Hüpfen, Zoomen bei Hover | ruhige Oberfläche |
| Begrüßungen, Werbetexte, Erklärungen zur Oberfläche | Inhalt |
| Beispielzahlen, falsche Live-Anzeigen | echter Stand oder nichts |
| Fußnoten, „Stand: 14:03 Uhr“, „Berechnet aus …“ | weglassen oder `<Info>`, Alter der Daten nur beim Ziehen |

## 9. Prüfung vor jeder Veröffentlichung

- [ ] 320, 393 und 1024 pt Breite, hell und dunkel, ohne seitliches Scrollen
- [ ] Mit vergrößerter Schrift lesbar
- [ ] Lange Vereinsnamen brechen nichts
- [ ] Leerer Zustand und Ausfall einer Quelle sehen gewollt aus
- [ ] Jede Fläche, Linie und Farbe hat einen Grund. Wenn nicht, weg damit.

## 10. Bausteine

Aus `src/ui/parts.tsx`, nicht nachbauen: `Logo`, `Info`, `Sheet`, `Segments`, `Menu`, `MatchRow`, `Duel`, `Result`, `Live`, `Playing`, `Empty`. Turnierbaum: `Tree`, Gruppen und Runden: `Stages`, Spiel ohne eigenen Verein: `Pairing`. Klassen: `.list` mit `.row`, `.icon-button`, `.text-button`, `.big-button`. Eigene Stile je Bereich in `src/views/<bereich>.css`.

## Quellen

- Apple Human Interface Guidelines: [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [Typography](https://developer.apple.com/design/human-interface-guidelines/typography)
- Refero: [Anti-AI-Slop](https://github.com/referodesign/refero_skill)
- Supercharge Design: [60 signs of AI slop in UI design](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design)
