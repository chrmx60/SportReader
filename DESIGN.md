# Design-Regelwerk

Maßstab ist eine gute iOS-App: Der Inhalt steht vorn, die Oberfläche tritt zurück. Jede Regel hier ist prüfbar. Wer davon abweicht, begründet es im Commit.

## 1. Grundsätze

1. **Inhalt ist die Gestaltung.** Ergebnis, Platz, Anstoßzeit und Schlagzeile tragen die Seite. Nichts wird hinzugefügt, nur weil eine Fläche leer ist.
2. **Plattform vor Eigenbau.** Tabbar, Segmente, Listen und Sheets verhalten sich wie auf iOS.
3. **Ehrliche Daten.** Fehlt etwas, sagt die App das. Keine Platzhalterzahlen, keine erfundenen Live-Anzeigen.

## 2. Schrift

- Systemschrift, keine Webfonts. Auf Apple-Geräten ist das San Francisco, und die Größe folgt der Textgröße aus den iOS-Einstellungen.
- Nur diese Stufen (Größe/Zeile in pt): Large Title 34/41 fett, Title 2 22/28 fett, Title 3 20/25 halbfett, Headline 17/22 halbfett, Body 17/22, Subhead 15/20, Footnote 13/18, Caption 11/13.
- Nichts unter 11 pt. Zahlen in Tabellen und Ergebnissen immer mit gleicher Ziffernbreite.
- Hierarchie entsteht durch Größe und Gewicht, nicht durch Farbe, Versalien oder Sperrung.

## 3. Farbe

- Hintergrund Weiß oder Schwarz, Text in zwei Stufen, eine Akzentfarbe für Bedienbares.
- **Vereinsfarben sind Daten.** Sie erscheinen nur in der kleinen Farbmarke neben dem Vereinsnamen, nie als Fläche, Verlauf oder Randstreifen.
- Rot heißt live, sonst nichts. Sieg und Niederlage tragen immer auch einen Buchstaben (S, U, N).
- Textkontrast mindestens 4,5:1, in hell und dunkel getrennt geprüft.

## 4. Raum und Form

- Raster 4 pt, Seitenrand 16 pt (20 pt ab 430 pt Breite).
- Listen laufen auf der Seite, getrennt durch Haarlinien, die am Text beginnen. Gruppierte Flächen gibt es nur in der Übersicht und in Sheets.
- Keine Fläche in einer Fläche. Keine Schatten auf Inhalten.
- Tippflächen mindestens 44 × 44 pt.
- Transluzentes Material nur für die Navigationsebene: Titelleiste und Tabbar.

## 5. Navigation

- Fünf Tabs, immer sichtbar, Symbol und ein Wort. Jeder Tab behält seine Scrollposition.
- Großer Titel, der beim Scrollen in die Leiste wandert.
- Ein Verein pro Ansicht, Wechsel über Segmente. Die Wahl gilt in allen Tabs.
- Details öffnen als Sheet, „Fertig“ schließt.

## 6. Bewegung

- Nur als Antwort auf eine Handlung, höchstens 350 ms. Nichts blendet beim Scrollen ein.
- „Bewegung reduzieren“ schaltet alles ab.

## 7. Sprache

- Kurz, deutsch, aus Fansicht verständlich. „Nächstes Spiel“, nicht „Upcoming Match“.
- Zeiten so, wie man sie sagt: Heute, Morgen, Sa. 2. Jan.
- Fehler nennen Ursache und nächsten Schritt.

## 8. Das kommt nicht vor

| Muster | Stattdessen |
|---|---|
| Verläufe, Lila/Indigo, Leuchteffekte | Weiß, Schwarz, eine Akzentfarbe |
| Raster aus gleichen Kacheln mit Icon, Zahl und Label | Liste mit Zeilen |
| Alles in abgerundeten Kästen, Kästen in Kästen | Haarlinien und Abstand |
| Farbiger Streifen am linken Rand | Farbmarke neben dem Namen |
| Pillen, Badges und Punkte ohne Information | weglassen |
| Kleine gesperrte Versalien über Überschriften | eine Überschrift |
| Emojis oder Funkelsterne als Icons | ein Iconsatz, eine Strichstärke |
| Einblenden beim Scrollen, Hüpfen, Zoomen bei Hover | ruhige Oberfläche |
| Begrüßungen, Werbetexte, Erklärungen zur Oberfläche | Inhalt |
| Beispielzahlen, falsche Live-Anzeigen | echter Stand mit Uhrzeit |

## 9. Prüfung vor jeder Veröffentlichung

- [ ] 320, 393 und 1024 pt Breite, hell und dunkel, ohne seitliches Scrollen
- [ ] Mit vergrößerter Schrift lesbar
- [ ] Lange Vereinsnamen brechen nichts
- [ ] Leerer Zustand und Ausfall einer Quelle sehen gewollt aus
- [ ] Jede Fläche, Linie und Farbe hat einen Grund. Wenn nicht, weg damit.

## Quellen

- Apple Human Interface Guidelines: [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [Typography](https://developer.apple.com/design/human-interface-guidelines/typography)
- Refero: [Anti-AI-Slop](https://github.com/referodesign/refero_skill)
- Supercharge Design: [60 signs of AI slop in UI design](https://supercharge.design/blog/60-signs-of-ai-slop-in-ui-design)
