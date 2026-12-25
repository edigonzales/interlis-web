---
name: check-web-runtime
description: Prüfe Änderungen an der INTERLIS-Bridge, dem TypeScript-Client, Worker, TeaVM oder GraalVM Web Image und die ausgelieferten Browserdateien.
---

Lies den [Bridge-Vertrag](../../../docs/contracts/bridge-protocol.md) und die [Buildanleitung](../../../docs/development/build.md). Prüfe den Node-Pin und installiere die gesperrten npm-Abhängigkeiten.

1. Wähle für eine Protokolländerung einen passenden JUnit-Test unter `:interlis-wasm-bridge:test` und prüfe die entsprechenden Anfragen und Antworten im Client. Prüfe Präzision, Revisionen und Fehlerzustände.
2. Prüfe generierte Backends mit `teavmJsTest teavmWasmTest` oder `webImageSmoke`. Nutze bei lokalen SDK-Änderungen `--include-build`. Prüfe mit `validationBrowserSmoke` die separate Validatorprobe bei Änderungen des Prüfkerns.
3. Verwende für Client und Worker `browserClientTest browserSmoke`. Vergleiche in `build/web/build-manifest.json` den Web-Commit mit HEAD und die Werkzeugversion mit der CLI. Prüfe bei einer Browserfreigabe alle zugesagten Browser.
4. Nenne getestete Laufzeiten, berührte Verträge, tatsächliche Ergebnisse und verbleibende Grenzen.
