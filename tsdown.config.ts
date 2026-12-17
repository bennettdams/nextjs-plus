import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    "routes/index": "src/routes/index.ts",
    "search-params/index": "src/search-params/index.ts",
  },
  format: "esm",
  platform: "neutral",
  target: "es2022",
  dts: true,
  sourcemap: true,
  minify: false,
  clean: true,
});
