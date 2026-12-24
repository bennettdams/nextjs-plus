/**
 * Give the Next.js test app the files a consumer would receive from npm.
 *
 * npm workspaces link nextjs-plus to the repository root. That link can make
 * tests pass even when a file is missing from the published package. Run this
 * from the repo root via `npm run e2e:prepare` after changing the library.
 * The E2E commands already run it before building the production app.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const packDir = resolve(".pack");
mkdirSync(packDir, { recursive: true });

// Use the parent script's npm CLI. e2e:prepare already ran tsdown, so skip
// the prepack build and keep stdout as JSON to read the versioned filename.
const output = execFileSync(
  process.execPath,
  [process.env.npm_execpath, "pack", "--ignore-scripts", "--json", "--pack-destination", packDir],
  { encoding: "utf8" },
);
const [{ filename }] = JSON.parse(output);

// npm ci provides the app's dependencies. A package in the app's own
// node_modules takes precedence over the workspace link. Replace that copy
// entirely so files removed from the latest build can't survive a rerun.
const target = resolve("examples/todo-app/node_modules/nextjs-plus");
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
// npm puts every file under package/ inside the archive. Strip that prefix
// so package.json sits directly inside node_modules/nextjs-plus.
execFileSync("tar", ["-xzf", resolve(packDir, filename), "-C", target, "--strip-components=1"]);

// Resolve from the app's location and follow symlinks. Fail before Next.js
// builds if the public import points anywhere except the unpacked copy.
const fromApp = createRequire(resolve("examples/todo-app/package.json"));
const manifest = JSON.parse(readFileSync(resolve(target, "package.json"), "utf8"));
assert.deepEqual(Object.keys(manifest.exports).sort(), [".", "./client", "./server"]);

for (const entry of ["index", "client", "server"]) {
  const specifier = entry === "index" ? "nextjs-plus" : `nextjs-plus/${entry}`;
  const file = fromApp.resolve(specifier);
  assert.equal(realpathSync(file), realpathSync(resolve(target, `dist/${entry}.js`)));
  const source = readFileSync(file, "utf8");
  // The client entry also exports shared helpers. Only the modules behind its
  // client helpers have the directive.
  assert.equal(source.includes('"use client"'), false);
  assert.equal(source.includes('import "server-only"'), entry === "server");
  assert.throws(() => fromApp.resolve(`nextjs-plus/dist/${entry}.js`), {
    code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
  });
}
for (const file of [
  "actions/client/form",
  "actions/client/callbacks",
  "search-params/client/index",
]) {
  const source = readFileSync(resolve(target, `dist/${file}.js`), "utf8");
  assert.ok(source.startsWith('"use client"'));
}
console.log("Prepared", filename, "for the Next.js app");
