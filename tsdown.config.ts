import { defineConfig, type UserConfig } from "tsdown";

const shared: UserConfig = {
  entry: {
    index: "src/index.ts",
    server: "src/server.ts",
    client: "src/client.ts",
  },
  // prepare-e2e.mjs checks the "use client" directives in the packed files.
  checks: { moduleLevelDirective: false },
  format: "esm",
  platform: "neutral",
  target: "es2022",
};

export default defineConfig([
  // Keep one JavaScript file per module. Merged chunks would drop "use client" from
  // the hooks and pull unused helpers into the app.
  { ...shared, unbundle: true, dts: false, sourcemap: true, minify: false, clean: true },
  // Bundle the types. Otherwise apps that emit declarations can't name internal types.
  { ...shared, dts: { emitDtsOnly: true }, clean: false },
]);
