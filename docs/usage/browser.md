# Browserclient

Die Demo analysiert und kompiliert den Modelltext mit TeaVM-WasmGC in
einem Worker. Die Demo zeigt aktuelle Diagrammantworten als JSON. Interaktives UML,
Layout und Bildexport gehören zur VS-Code-Extension.
Der JavaScript-Backendpfad und GraalVM Web Image dienen als weitere
Laufzeitpfade. Die [Bridge](../contracts/bridge-protocol.md) ist die
gemeinsame Protokollgrenze.

Mit den [Buildvoraussetzungen](../development/build.md) starten.

```sh
./gradlew "-PnodeExecutable=$(command -v node)" :interlis-wasm-teavm:prepareBrowserHarness
jwebserver -p 8080 -d interlis-wasm-teavm/build/web
```

Öffne [die lokale Demo](http://127.0.0.1:8080/) über HTTP, damit Worker,
ES-Module und Wasm zusammen geladen werden. Der TypeScript-Client besitzt
Sitzung und Transport. Er unterstützt Modelltexte, Analyse, Compile,
revisionstreue Abfragen und die Diagrammprojektion. Fremde Modelle beschafft der Host
nach expliziter Policy. Die Bridge führt keine versteckten Abrufe aus.
Der [Buildvertrag](../development/build.md#portable-backends) beschreibt die direkten Browserprüfungen.

## Einbettung

Stelle den entpackten Ordner per HTTP bereit. `-d` wählt bei `jwebserver` den Ordner, `-p` den Port. Die Demo bindet standardmässig an Loopback. Der Server muss `.wasm` als `application/wasm` liefern. Dieses ES-Modul liegt im selben Ordner wie `compiler-client.js`.

```js
import {CompilerClient} from './compiler-client.js';

const client = new CompilerClient();
try {
  const sourceId = 'memory:/demo.ili';
  const text = 'INTERLIS 2.4; MODEL Demo AT "https://example.org" VERSION "1" = END Demo.';
  const session = await client.openSession({sources: [{sourceId, text}]});
  const result = await client.compile(session, {
    expectedWorkspaceRevision: client.state(session).workspaceRevision,
    diagnosticLanguage: 'de',
    roots: [{kind: 'bySource', source: sourceId}]
  });
  const diagnostics = result.outcome === 'failed' ? [result.diagnostic]
    : result.outcome === 'cancelled' ? [] : result.diagnostics;
  for (const diagnostic of diagnostics) {
    console.log(diagnostic.message);
    if (diagnostic.hint) console.log(diagnostic.hint);
  }
  await client.closeSession(session);
} finally {
  await client.dispose();
}
```

Ohne `diagnosticLanguage` erhältst du englische Meldungen. Bei `analyze`
funktioniert dieselbe Option. Verwende im DOM `element.textContent = diagnostic.message`,
denn eine Meldung kann Text aus dem Modell enthalten. Für die Markierung im
Editor steht weiterhin `diagnostic.range` zur Verfügung.

Optionale Parameter von `new CompilerClient(options)`

| Option | Standard und Wirkung |
|---|---|
| `workerFactory` | Erzeugt einen Worker für `worker.js` relativ zum Client. Für einen eigenen Transport eine Factory übergeben. |
| `maxQueuedRequests` | 128 wartende Anfragen, zulässig sind 1 bis 1024. Ein voller Puffer führt zu `LIMIT_EXCEEDED`. |
| `startupTimeoutMs` | 30 000 ms bis zur Bereitschaft des Workers. |
| `onFailure` | Optionaler Callback für Workerfehler. |
| `onRestored` | Optionaler Callback mit den alten und neuen Sitzungskennungen nach Wiederherstellung. |

`openSession` akzeptiert Quellen, Workspace-Konfiguration und Limits. Verwende die bestätigte Revision und gib abgelöste Snapshots mit `releaseSnapshot` frei. `requestId` und `signal` steuern den [Abbruch](../contracts/bridge-protocol.md#tatsächliches-abbruchverhalten).
