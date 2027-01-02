# Datenformat der Statistiken

`scripts/stats.mjs` legt diese Dateien auf dem Zweig `data` ab. Ausführliche Daten gibt es bisher nur für die DEL (`del`).

## Spieler-ID

`<liga>-<Nummer der Quelle>`, zum Beispiel `del-3575`. Sie bleibt über Saisons und Vereinswechsel gleich und verbindet alle Dateien. Torschützen im Fußball haben keine eigene ID, die Quelle nennt nur Namen.

## players/del.json

`{ key, season, updatedAt, players: [...] }`, je Spieler: `id`, `name`, `first`, `last`, `team` (slug), `no`, `pos` (`G` Tor, `D` Abwehr, `F` Sturm), `born` (JJJJ-MM-TT), `height` cm, `weight` kg, `shoots` (`L`/`R`), `nation`, `birthplace`. Unbekanntes ist `null`.

## stats/del.json

- `cols`: Spaltennamen für Feldspieler `p`, Torhüter `k`, Teams `t`, Reihen `l`
- `splits`: `all`, `home`, `away`, `last10`, darin je `p`, `k`, `t` als `{ id: [Werte] }`
- `lines`: je Verein Sturmreihen und Abwehrpaare mit mindestens 20 gemeinsamen Minuten bei 5 gegen 5
- `xgScale`: Faktor, mit dem erwartete Tore auf das Torniveau der Saison gebracht werden

Alle Werte sind Zählwerte. Quoten rechnet die App in `src/lib/metrics.ts`. Dort wird auch ein neuer Wert ergänzt.

| Spalte | Bedeutung |
|---|---|
| `a1`, `a2` | erste und zweite Vorlage |
| `p5` | Punkte bei 5 gegen 5 |
| `sog`, `miss`, `bkd` | Schüsse aufs Tor, vorbei, geblockt |
| `slot`, `ixg` | Abschlüsse aus dem Slot, eigene erwartete Tore |
| `toi5`, `cf`/`ca`, `sf`/`sa`, `xgf`/`xga`, `gf`/`ga` | bei 5 gegen 5 mit dem Spieler auf dem Eis: Sekunden, Schussversuche, Schüsse aufs Tor, erwartete Tore, Tore, jeweils für und gegen |
| `off…` | dasselbe für das Team ohne ihn |
| `hdsa`, `hdga`, `qs` | Torhüter: Schüsse und Tore aus dem Slot, Spiele ab 90 % Fangquote |

## log/del/&lt;verein&gt;.json

Dieselben Zeilen Spiel für Spiel. Aus ihnen entstehen die Summen, deshalb nicht löschen.

## game/del/&lt;tag&gt;-&lt;heim&gt;.json

Ein Spiel für die Spielseite, Tag in deutscher Zeit, Heimverein als slug. `xg` sind die aufsummierten erwarteten Tore nach jeder Minute, noch ohne `scale` (= `xgScale` der Saison). `goals` nennt Sekunde, Seite, Schütze, Vorlagen und Art (`PP`, `SH`, `EN` leeres Tor, `PS` Penalty). `home` und `away` haben je eine Teamzeile `t` und Zeilen für Feldspieler `p` und Torhüter `k`, Spalten in `cols`. Nur die laufende Saison. Fehlt eine Datei, lädt der nächste Lauf das Spiel neu.

`form` ist die Fassung des Formats (`FORM` in scripts/lib/del.mjs), eine höhere Zahl lädt alle Spiele neu. Dazu `parts` (je Drittel, Verlängerung als viertes: Teamwerte), `penalties` (`served`: wer absitzt, `taken`: Ausgang des Penaltyschusses), `more` (Auszeiten, Torhüterwechsel, Penaltyschießen) und `staff` (Schiedsrichter, Trainer). Einzelne Schüsse stehen bewusst nicht darin, die Schusskarte lädt sie im Browser direkt aus der Quelle.

## live/del.json

`ids`: `<tag>-<heim>` zu `[Spiel, Heim, Gast]` bei der Liga, `scale`: Umrechnung der erwarteten Tore. Damit liest die App laufende Spiele selbst aus der Quelle (`src/lib/live.ts`, alle 30 Sekunden).

## shots/del.json

Schusskarte: `p` je Spieler, `t` je Team, `a` gegen das Team. Feld = Spalte × 15 + Reihe, 2 × 2 Meter in der Angriffshälfte, Wert `[Versuche, Tore]` ohne geblockte Schüsse.

## Frühere Saisons

`stats/del-<jahr>.json`, `players/del-<jahr>.json` und `shots/del-<jahr>.json` haben dasselbe Format wie die laufende Saison, `<jahr>` ist das Jahr des Saisonbeginns. In `stats` kommen `teams` (die Vereine von damals) und `results` (Werte aus den Ergebnissen) dazu. Jede Saison wird einmal berechnet und dann nicht mehr angefasst. Nur die Hauptrunde zählt.

Die erste Saison ist 2021/22. Davor fehlen in der Quelle die Wechsel und damit alle Werte bei 5 gegen 5, vor 2018/19 auch die Eiszeiten.

`career/del.json` enthält die Saisonsummen der heutigen Spieler: `{ cols, seasons: [{ season, xgScale, p, k }] }`, neueste Saison zuerst, je Spieler `{ team, v }`.

## Herkunft

Spieldaten der PENNY DEL. Das Impressum der Liga erlaubt Kopien nur privat und nichtkommerziell. Veröffentlicht werden deshalb berechnete Werte mit Quellenangabe, keine Rohdaten. Gegenprobe am 1.1.2027: Tore, Vorlagen, Schüsse, Eiszeit und Bullys stimmen mit den Saisonsummen der Liga überein. Nach einem Vereinswechsel zählt die Liga je Verein, die App zusammen.
