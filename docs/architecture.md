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

## XTF im dedizierten Worker

Der separate TeaVM-Quellsatz `xtf` bindet die SDK-Reader für 2.3 und 2.4
ein. `BrowserXtf` liest mit `XtfHeaderProbe` die geordneten Deklarationen.
Nach dem Compiler-Gate öffnet `open(plan)` die gleiche Datei erneut und
liefert einen Java-`TransferReader` für FULL mit dem Leseprofil DMAV 1.1
bei 2.4. Sein Besitzer ruft `readNext(token)` bis zum Ende auf und
schliesst ihn auch bei Fehler oder Abbruch. Die Modellauflösung und das
Schreiben nach DuckDB liegen ausserhalb dieses Adapters.

Der Worker stellt `xtfParser` aus `src/xtf/xml.js` bereit. `fileSource(blob)`
liest mit FileReaderSync jeweils höchstens 8192 Bytes aus Blob-Slices.
Der SDK-Stream begrenzt die Bytes je Parseroperation. Ein inkrementeller
UTF-8-Decoder mit Fehlerabbruch und saxes liefern die XML-Ereignisse
eines Blocks. `BrowserXml` adaptiert die vom SDK genutzten StAX-Methoden.
Die TeaVM-Laufzeit bezieht QName und StAX-Typen aus stax-api. Es läuft kein
JDK-XML-Parser im Browser. Der JVM-Compiler bleibt von saxes unabhängig.

Eine laufende Operation kann einen noch unvollständigen XML-Token halten.
Der Transferkern hält ausserdem die bereits gesehenen IDs. Die blockweise
Verarbeitung garantiert deshalb keine feste Speicherobergrenze für den
gesamten Import. Bei Abbruch zwischen Ereignissen darf der Worker keine
weiteren Objekte liefern. Für sofortigen Abbruch während eines synchronen
Aufrufs kann der Host den isolierten Worker beenden.

Der XTF-Worker verwendet für das IQL-Terminal den gemeinsamen Java-Compiler
für IQL aus interlis-explorer. Die Gradle-Abhängigkeit im Source Set xtf
ist nicht transitiv, damit kein JDBC-Treiber mitgeliefert wird. Die
Ressourcenverwaltung bleibt beim Browserhost. Der TransferPlan überlebt
das Reader-Ende innerhalb desselben Workers. Details stehen im
[Bridge-Vertrag](contracts/bridge-protocol.md#iql-adapter-v1-der-separaten-xtf-probe).
