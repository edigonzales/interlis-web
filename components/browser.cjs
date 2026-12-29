const { chromium } = require("../interlis-wasm-teavm/node_modules/playwright");
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  http = require("node:http"),
  path = require("node:path");
const site = fs.mkdtempSync(require("node:os").tmpdir() + "/components-");
fs.cpSync("build/components", site, { recursive: true });
fs.cpSync("../interlis-lab-web-component/dist", site + "/lab", {
  recursive: true,
});
const book = "../interlis-lab-web-component/test-page/labs/tramlinie/";
fs.copyFileSync(book + "lab.json", site + "/lab.json");
fs.writeFileSync(
  site + "/Bahnen.ili",
  fs
    .readFileSync(book + "Bahnen.ili", "utf8")
    .replaceAll("Tramlinie", "Testlinie"),
);
fs.writeFileSync(
  site + "/index.html",
  `<interlis-lab src="lab.json"></interlis-lab><interlis-diagram src="Bahnen.ili"></interlis-diagram>
<script type="module">
import {registerLab} from './lab/interlis-lab.js'
import {registerDiagram} from './diagram/element.js'
const loadCompiler=()=>import('./runtime/compiler-service.js')
registerLab({loadCompiler});registerDiagram({loadCompiler})
</script>`,
);
const server = http.createServer((req, res) => {
  const file = path.resolve(site, "." + req.url);
  if (!file.startsWith(site + "/") || !fs.existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    file.endsWith(".js")
      ? "text/javascript"
      : file.endsWith(".wasm")
        ? "application/wasm"
        : "text/html",
  );
  res.end(fs.readFileSync(file));
});
server.listen(0, "127.0.0.1", async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    await page.addInitScript(() => {
      window.workers = [];
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          workers.push(this);
        }
      };
    });
    await page.route("**/worker.js", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replace(
          "importScripts(",
          "console.info('WASM init'); importScripts(",
        ),
      });
    });
    let starts = 0;
    page.on("console", (msg) => {
      if (msg.text() === "WASM init") starts++;
    });
    await page.goto(
      "http://127.0.0.1:" + server.address().port + "/index.html",
    );
    const lab = page.locator("interlis-lab"),
      diagram = page.locator("interlis-diagram");
    assert.equal(await page.evaluate(() => workers.length), 0);
    await Promise.all([
      lab
        .locator("summary")
        .first()
        .evaluate((b) => b.click()),
      diagram.locator("button").evaluate((b) => b.click()),
    ]);
    await lab.locator(".ok").waitFor();
    await diagram.getByText("Testlinie", { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => workers.length), 1);
    assert.equal(starts, 1);
    await lab.getByText("101", { exact: true }).click();
    await lab.locator(".warn").waitFor();
    await diagram.getByText("Testlinie → Bahn").waitFor();
    await page.evaluate(async () => {
      const api = await import("./runtime/compiler-service.js");
      const sourceId = "memory:/Bahnen.ili",
        text = await (await fetch("Bahnen.ili")).text();
      const sources = [{ sourceId, text }],
        roots = [{ kind: "bySource", source: sourceId }];
      const stop = new AbortController();
      await api.withSession({ sources, signal: stop.signal }, async (s) => {
        const pending = s.compile({ roots });
        stop.abort();
        await pending.then(
          () => {
            throw Error("Expected cancellation");
          },
          (e) => {
            if (e.name !== "AbortError") throw e;
          },
        );
      });
      window.restored = api.withSession({ sources }, async (s) => {
        await s.compile({ roots });
        await new Promise((resolve) => (window.resume = resolve));
        return (await s.compile({ roots })).outcome;
      });
    });
    await page.waitForFunction(() => window.resume !== undefined);
    await page.evaluate(() => {
      workers[0].terminate();
      workers[0].onerror(new ErrorEvent("error"));
    });
    await page.waitForFunction(() => workers.length === 2);
    await lab.evaluate((el) => el.remove());
    await diagram.locator("button").click();
    await diagram.getByText("Testlinie", { exact: true }).waitFor();
    assert.equal(
      await page.evaluate(() => {
        resume();
        return restored;
      }),
      "succeeded",
    );
    assert.equal(starts, 2);
    console.log("Shared worker and recovery OK");
  } finally {
    await browser.close();
    server.close();
  }
});
