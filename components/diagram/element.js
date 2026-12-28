// Small consumer of the compiler's diagram projection. No dependency on Lab.
export function registerDiagram({ loadCompiler }) {
  customElements.define(
    "interlis-diagram",
    class extends HTMLElement {
      root = this.attachShadow({ mode: "open" });
      set projection(graph) {
        const out = this.root.querySelector("div");
        if (!out) return;
        out.replaceChildren();
        if (!graph) return;
        const add = (parent, tag, label) => {
          const el = document.createElement(tag);
          el.textContent = label;
          parent.append(el);
        };
        for (const node of graph.nodes.filter((n) => n.kind === "CLASS")) {
          const box = document.createElement("article");
          add(box, "strong", node.label);
          for (const m of node.compartments.flatMap((c) => c.members))
            add(box, "code", m.label + " : " + m.typeLabel);
          out.append(box);
        }
        for (const edge of graph.edges.filter(
          (e) => e.kind.includes("INHERIT") || e.kind.includes("EXTEND"),
        )) {
          const name = (end) =>
            graph.nodes.find((n) => n.id === end.elementId)?.label;
          add(out, "p", name(edge.source) + " → " + name(edge.target));
        }
        if (!out.childElementCount)
          out.textContent = "Keine Klassen vorhanden.";
      }
      disconnectedCallback() {
        this.run?.abort();
      }
      connectedCallback() {
        this.root.innerHTML = `<style>
    :host{display:block;margin-block:1rem}:host([data-mode=projection]){margin:0}
    div:not(:empty){display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
    article{flex:1;min-width:min(100%,11rem);overflow-wrap:anywhere}
    p{flex-basis:100%;text-align:center;font-size:.91em;color:#405667}button{font:inherit;color:#066458;background:white;padding:.55em 1em;border:1px solid;border-radius:5px;cursor:pointer}
    article{display:inline-block;vertical-align:top;margin:0;border:1px solid #508178;border-radius:5px}
    strong,code{display:block;padding:.4em .8em}strong{background:#e4f4ed;text-align:center}p{margin:.4em}
    </style><button type="button">Klassen anzeigen</button><div role="status"></div>`;
        const button = this.root.querySelector("button"),
          out = this.root.querySelector("div");
        if (this.dataset.mode === "projection") {
          button.remove();
          out.removeAttribute("role");
          return;
        }
        button.onclick = async () => {
          this.run?.abort();
          const { signal } = (this.run = new AbortController());
          out.textContent = "Modell wird gelesen …";
          try {
            const response = await fetch(this.getAttribute("src"), { signal });
            if (!response.ok) throw Error();
            const text = await response.text(),
              sourceId = "memory:/Bahnen.ili";
            const service = await loadCompiler();
            const graph = await service.withSession(
              { sources: [{ sourceId, text }], signal },
              async (session) => {
                const result = await session.compile({
                  roots: [{ kind: "bySource", source: sourceId }],
                });
                return result.outcome === "succeeded"
                  ? session.diagram(result.schemaId)
                  : null;
              },
            );
            signal.throwIfAborted();
            out.textContent = graph
              ? ""
              : "Das Modell konnte nicht kompiliert werden.";
            if (!graph) return;
            this.projection = graph;
            button.textContent = "Klassen neu laden";
          } catch {
            if (!signal.aborted)
              out.textContent =
                "Diagramm nicht verfügbar. Bitte erneut versuchen.";
          }
        };
      }
    },
  );
}
