import type { NextConfig } from "next";
import { version } from "next/package.json";

// The 16.0 compatibility run predates this configuration option.
const minor = Number(version.split(".")[1]);
const config: NextConfig = {
  cacheComponents: true,
  ...(minor >= 5 && { partialPrefetching: true }),
  typedRoutes: true,
};

export default config;
