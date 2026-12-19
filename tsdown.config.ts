import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    "actions/index": "src/actions/index.ts",
    "actions/client/index": "src/actions/client/index.ts",
    "cache/index": "src/cache/index.ts",
    "form-data/index": "src/form-data/index.ts",
    "routes/index": "src/routes/index.ts",
    "search-params/index": "src/search-params/index.ts",
    "search-params/client/index": "src/search-params/client/index.ts",
  },
  // The packed entry points are checked for "use client" in prepare-e2e.mjs.
  checks: { moduleLevelDirective: false },
  format: "esm",
  platform: "neutral",
  target: "es2022",
  dts: true,
  sourcemap: true,
  minify: false,
  clean: true,
});
