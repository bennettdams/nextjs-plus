import type { NextConfig } from "next";
import { version } from "next/package.json";
import { testRedirects } from "./app/(e2e)/redirects";

// Earlier Next.js 16 releases lack the partialPrefetching option.
const minor = Number(version.split(".")[1]);
const config: NextConfig = {
  cacheComponents: true,
  ...(minor >= 4 && { partialPrefetching: true }),
  typedRoutes: true,
  // Only for the browser tests. Remove it in your app.
  redirects: testRedirects,
};

export default config;
