# Browserkomponenten 1.0.0

Nach `prepareBrowserHarness` im Repository-Stamm `node components/package.mjs`
ausführen. Alternativ zeigt `INTERLIS_WEB_DIST` auf ein entpacktes Browserpaket.
Der Build prüft die Dateien anhand des Manifests und liefert unter
`build/components` den Dienst und die Diagrammprobe für Protokoll 3.1.
Für die Browserprobe mit gebautem Lab und Handbuch neben diesem Checkout
`node components/browser.cjs` ausführen.

Alle Verbraucher importieren dieselbe URL von `runtime/compiler-service.js`.
API 1 bietet `withSession({sources, signal}, async session => …)` für einen
abgegrenzten Auftrag. In der Sitzung stehen compile, diagram, query, update
und release zur Verfügung. Bezeichner aus einer Sitzung gelten nur bis zum
Schliessen oder Neustart. Der Dienst schliesst die Sitzung auch bei Ausnahmen.
Ein Abbruch verwirft die Antwort eines laufenden synchronen Auftrags. Der
Worker bleibt für andere Elemente erhalten. Beim Verlassen des Dokuments
wird er beendet, ausser der Browser legt die Seite im Navigationscache ab.

Die Diagrammprobe zeigt Klassen, Mitglieder und Vererbung eines einzelnen
Modells. Sie liest die statische Quelle unabhängig von den Lab-Entwürfen.

Ab Diagramm 1.1.0 kann ein Aufrufer `data-mode="projection"` setzen und nach
dem Einbinden der Komponente deren Eigenschaft `projection` mit der fertigen
Projektion belegen. `undefined` leert die Anzeige. In diesem Modus öffnet das
Diagramm keine eigene Sitzung. Der eigenständige Modus mit `src` bleibt verfügbar.
