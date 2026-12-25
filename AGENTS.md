# Arbeitsregeln für interlis-web

- Prüfe Branch, Index und Arbeitsbaum. Erhalte fremde Änderungen. Lies [Architektur](docs/architecture.md) und [Bridge-Vertrag](docs/contracts/bridge-protocol.md).
- Unterstütze INTERLIS 2.3 und 2.4. Compiler, Modell, Workspace und Diagrammprojektion kommen aus dem Compiler-SDK. Die Bridge verwaltet Sitzungen, der Host verwaltet externe Quellen. Kapsle TeaVM- und Web-Image-Typen in ihren Adaptern.
- Erhalte exakte Dezimalwerte, UTF-16-Bereiche, Revisionen und Sitzungsgrenzen. Verwirf veraltete Antworten. Unterscheide Abbruch, ungültige Quellen, fehlende Eingaben, Limits und Laufzeitfehler. Gib Worker und Snapshots frei.
- Produktionscode und API-Namen sind Englisch. Pflege Javadoc, TypeScript, Verträge, Beispiele und Tests gemeinsam. Dokumentiere betroffene Vertragsversionen und versioniere inkompatible Änderungen.
- Verwende den Java-25-Wrapper und die gepinnten Node-Abhängigkeiten. Nutze gezielte JUnit- und Node-Tests. Prüfe Backendänderungen am erzeugten Artefakt und Workeränderungen im echten Browser. Keine abgeschwächten Assertions oder Testregister. Berichte ausgelassene Prüfungen.
- Verwende für lokale SDK-Änderungen Gradle Composite Builds. Die [CI](docs/development/build.md) liefert die getesteten Pakete auf main. Veröffentlichungen brauchen einen expliziten Auftrag.
