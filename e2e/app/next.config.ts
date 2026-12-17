import type { NextConfig } from "next";
import { version } from "next/package.json";

// Earlier Next.js 16 releases lack the partialPrefetching option.
const minor = Number(version.split(".")[1]);
const config: NextConfig = {
  cacheComponents: true,
  ...(minor >= 4 && { partialPrefetching: true }),
  typedRoutes: true,
  // WebKit cannot fulfill an intercepted request with a redirect in Playwright.
  redirects: () =>
    Promise.resolve([
      {
        source: "/todos",
        has: [
          { type: "header", key: "x-test-redirect", value: "open" },
          { type: "query", key: "status", value: "done" },
        ],
        destination: "/todos?status=open",
        permanent: false,
      },
    ]),
};

export default config;
