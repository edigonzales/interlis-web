# INTERLIS Web

Analysiere und kompiliere INTERLIS 2.3 und 2.4 im Browser. Der TypeScript-Client führt den Compiler über TeaVM WasmGC in einem Worker aus.

## Voraussetzungen

Für den Build brauchst du JDK 25, Node.js 24.22.0 und npm. Der Gradle-Wrapper lädt die SDKs als SOGEO-Snapshots. Ein fertiges Browserpaket findest du als `interlis-web-<commit>` beim [erfolgreichen main-Lauf](https://github.com/edigonzales/interlis-web/actions/workflows/ci.yml).

## Demo starten

```sh
npm ci --prefix interlis-wasm-teavm
./gradlew "-PnodeExecutable=$(command -v node)" prepareBrowserHarness
jwebserver -p 8080 -d interlis-wasm-teavm/build/web
```

Öffne [localhost](http://127.0.0.1:8080/) und wähle **Compile**. Für das Beispielmodell `Browser` zeigt die JSON-Antwort `"outcome": "succeeded"`. Beim fertigen Paket genügt der letzte Befehl mit dem entpackten Ordner als `-d`.

## Dokumentation

[Übersicht](docs/README.md) · [Browserclient](docs/usage/browser.md) · [Protokoll](docs/contracts/bridge-protocol.md) · [Build, Optionen und Tests](docs/development/build.md)
