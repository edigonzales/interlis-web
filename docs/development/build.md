# Build und Tests

Verwende Git, ein JDK 25, den Gradle-Wrapper und Node.js 24.22.0 mit npm. Unter Windows verwende `gradlew.bat`. Für `./gradlew check` genügen Git und das JDK. Die JVM-Tests prüfen die Bridge und die lokale Validierungsprobe.

## Portable Backends

```sh
export INTERLIS_NODE="$(command -v node)"
npm ci --prefix interlis-wasm-teavm
(cd interlis-wasm-teavm && npm exec -- playwright install chromium)
./gradlew "-PnodeExecutable=$INTERLIS_NODE" check teavmJsTest teavmWasmTest \
  browserClientTest browserSmoke validationBrowserSmoke
```

| Aufgabe | Ergebnis |
|---|---|
| `teavmJsTest` und `teavmWasmTest` | Testen die generierten JS- und WasmGC-Compiler mit Node. |
| `buildBrowserTools` | Entpackt Diagrammverträge, prüft TypeScript einschliesslich eines Verbrauchers und baut die Clientdateien. |
| `browserClientTest` | Prüft Workertransport, Clientzustand und Projektion. |
| `buildWasmGC` | Erzeugt WasmGC und die zugehörige Runtime. |
| `prepareBrowserHarness` | Packt die [Demo](../usage/browser.md) unter `interlis-wasm-teavm/build/web` und vergleicht Werkzeug- und Protokollversion mit `interlis-compiler version --json`. |
| `browserSmoke` | Prüft Manifest und echten Worker einschliesslich Abbruch in Chromium. |
| `validationBrowserSmoke` | Prüft die separate WasmGC-Validierung in Chromium. |
| `browserCheck` | Wie `browserSmoke` mit Chromium, Firefox und WebKit. Installiere alle drei mit `npm exec -- playwright install chromium firefox webkit` im TeaVM-Modul. |
| `safariSmoke` | Prüft den installierten Safari mit aktivierter Remote-Automation auf macOS. |

## Optionen und lokale Entwicklung

- `-PnodeExecutable` wählt den absoluten Pfad zur Node-Datei. Standard ist `node` aus dem Gradle-Prozess. `nodeVersion` in `gradle.properties` definiert die geprüfte Version. `INTERLIS_NODE` ist im Beispiel eine Shellvariable.
- `-PinterlisVersion` wählt Compiler-SDK, Projektion und CLI-Bindist, `-PvalidatorVersion` den Prüfkern. Beide stehen auf `0.2.0-SNAPSHOT` aus [SOGEO](https://jars.sogeo.services/snapshots/). `--refresh-dependencies` prüft auf neue Snapshots. Drittbibliotheken kommen aus Maven Central. Optional aktivieren `sogeoMirrorUsername` und `sogeoMirrorPassword` in der persönlichen Gradle-Konfiguration den Mirror.
- `--include-build` ersetzt die jeweiligen Maven-Module durch lokale Projekte. Gib einen oder beide Checkout-Pfade an. Für den Versionsvergleich bleibt die veröffentlichte CLI-Bindist massgeblich.

```sh
./gradlew --include-build ../interlis-compiler --include-build ../interlis-validator \
  "-PnodeExecutable=$INTERLIS_NODE" check browserClientTest browserSmoke validationBrowserSmoke
```

## GraalVM Web Image

`webImageBuild` übersetzt die Bridge mit `native-image --tool:svm-wasm`. `webImageSmoke` lädt das JS-/Wasm-Paar aus `interlis-wasm-webimage/build/webimage` und prüft Unicode-Quellen, Fehlerklassifikation und Quellbereiche. Die Probe benötigt GraalVM mit Web Image und Binaryen mit `bin/wasm-opt`. Beide Pfade sind erforderlich. Gradle-Optionen gehen den Umgebungsvariablen `GRAALVM_HOME` und `BINARYEN_HOME` vor.

```sh
./gradlew "-PnodeExecutable=$INTERLIS_NODE" -PgraalVmHome=/pfad/graalvm \
  -PbinaryenHome=/pfad/binaryen webImageSmoke
```

Beim Import erfolgreich lokal geprüft mit Oracle GraalVM 25.0.3 und Binaryen 118 auf Apple Silicon. Web Image bleibt ein experimenteller Vergleich. GraalWasm ist eine Laufzeit für WebAssembly und für diese Probe nicht erforderlich.

## CI und Auslieferung

[Web CI](../../.github/workflows/ci.yml) prüft unter Linux bei Pull Requests, Push auf `main` und manuellem Start die JVM, TeaVM und Chromium. Erfolgreiche Pushes auf `main` stellen das vollständige Browserpaket `interlis-web-<commit>` und den separat getesteten JavaScript-Compiler `interlis-js-<commit>` als Actions-Artefakte bereit. Lade Wasm, Runtime, Client und Worker aus demselben Paket. Vor einer Browserfreigabe sind alle zugesagten Browser separat zu prüfen.

## Streaming-XTF prüfen

Verwende Java 25 und Node 24.22.0. Klone `interlis-compiler` und
`interlis-explorer` neben `interlis-web`. Gradle bezieht `interlis-transfer`
und `interlis-xtf` als Snapshots gemäss `transferVersion` in `gradle.properties`.
Für einen Quellbuild beider Module ergänze `--include-build ../interlis-transfer`.
Der Test verwendet die versionierten Beispieldaten aus
`../interlis-explorer/testdata/reference/iox`. Alternativ bezeichnet
`XTF_FIXTURES` den absoluten Pfad zum Verzeichnis mit ili23 und ili24.

```sh
npm ci --prefix interlis-wasm-teavm
(cd interlis-wasm-teavm && npm exec -- playwright install chromium firefox webkit)
./gradlew --include-build ../interlis-compiler --include-build ../interlis-explorer xtfBrowserSmoke
XTF_BROWSER=firefox ./gradlew --include-build ../interlis-compiler --include-build ../interlis-explorer xtfBrowserSmoke
XTF_BROWSER=webkit ./gradlew --include-build ../interlis-compiler --include-build ../interlis-explorer xtfBrowserSmoke
```

`buildXtfWasm` erzeugt das Modul unter
`interlis-wasm-teavm/build/xtf/xtf.wasm`. Der Browsertest bündelt den
Testworker im Speicher und lädt das echte Modul mit der passenden Runtime.
Er prüft u.a. geteilte UTF-8-Zeichen, Abbruch, XML-Grenzen, verschachtelte
Strukturen, Verweise, Geometrien und 10 000 Objekte in Transferreihenfolge.
Die Probe wird separat ausgeführt und gehört nicht zum Compiler-Browserpaket.

Die XTF-Probe verwendet zusätzlich das Modul `interlis-explorer-projection`.
Sie prüft die SQL-Vervollständigung, getaggtes JSON, Listenpfade,
Referenzen, DECIMAL-Grenzen und bei 10 000 Objekten die Anzahl der
projizierten Zeilen. Die Diagnoseausgabe ist kein Bridge-Format.
