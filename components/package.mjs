import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
const root = process.env.INTERLIS_WEB_DIST || "interlis-wasm-teavm/build/web";
const out = resolve(process.argv[2] || "build/components");
const manifest = JSON.parse(readFileSync(root + "/build-manifest.json"));
if (manifest.versions.protocol !== "interlis.compiler/3.1")
  throw Error("Unsupported compiler protocol");
for (const name of [
  "worker.js",
  "compiler-client.js",
  "interlis-compiler.wasm",
  "interlis-compiler.wasm-runtime.js",
  "LICENSE",
  "UNICODE-LICENSE.txt",
  "licenses/ANTLR-BSD-3-Clause.txt",
  "licenses/LICENSE",
  "licenses/NOTICE",
]) {
  const bytes = readFileSync(root + "/" + name);
  if (
    createHash("sha256").update(bytes).digest("hex") !==
    manifest.resources[name].sha256
  )
    throw Error(name);
  mkdirSync(resolve(out, "runtime", name, ".."), { recursive: true });
  writeFileSync(resolve(out, "runtime", name), bytes);
}
for (const part of ["diagram", "runtime"]) {
  cpSync("components/" + part, out + "/" + part, { recursive: true });
  writeFileSync(
    out + "/" + part + "/component.json",
    JSON.stringify({
      name: part,
      version: part === "diagram" ? "1.1.0" : "1.0.0",
      compiler: manifest.gitCommit,
      api: 1,
      protocol: manifest.versions.protocol,
    }),
  );
}
