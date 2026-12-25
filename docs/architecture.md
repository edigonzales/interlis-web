# Architektur

| Modul | Verantwortung |
|---|---|
| `interlis-wasm-bridge` | Das JPMS-Modul `guru.interlis.wasm.bridge` dekodiert Anfragen, verwaltet Sitzungen und verwendet die öffentliche Compiler-, Modell-, Workspace- und Projektions-API. |
| `interlis-wasm-teavm` | TeaVM erzeugt JavaScript und WasmGC. Der TypeScript-Client steuert den Worker und verwirft überholte Antworten. Die Demo zeigt Diagrammdaten als JSON. |
| `interlis-wasm-webimage` | Der experimentelle Adapter kompiliert dieselbe Bridge mit GraalVM Web Image und prüft das Ergebnis mit Node. |

Der [Compiler](https://github.com/edigonzales/interlis-compiler) besitzt die fachliche Semantik und den Diagrammvertrag. Gradle entnimmt die beiden JSON-Schemas und die TypeScript-Typen dem Projektions-JAR. Die [VS-Code-Extension](https://github.com/edigonzales/interlis-vscode) besitzt Layout und Bildexport.

Der [Validator](https://github.com/edigonzales/interlis-validator) wird nur für ein separates Testmodul geladen. Die Probe kompiliert ein Modell und prüft neutrale Transferdaten in Chromium. Die Browserdemo enthält diesen Prüfkern nicht.

## Herkunft

Der [Import](https://github.com/edigonzales/interlis-web/commit/09e24c5c1800f774e1795d10e23c1b78bd6ca07a) übernimmt die drei Module, Tests und Verträge aus [interlis-compiler](https://github.com/edigonzales/interlis-compiler/tree/3b978419b68aa58a2259e6ed341d0fdc99c74cdd). Dort liegt die ältere Historie. SDK 0.23, Protokoll 3.1 und Diagrammschema 1.0 bleiben unverändert. Das Browsermanifest 4.0 erhält ein zusätzliches Feld für den Web-Commit. Bestehende Versionsfelder behalten ihre Bedeutung.
