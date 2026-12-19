import type { NextConfig } from "next";
import { version } from "next/package.json";
import { routes } from "./app/routes";
import { filters } from "./app/todos/filters";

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
        source: routes.todos.href(),
        has: [
          { type: "header", key: "x-test-redirect", value: "open" },
          { type: "query", key: filters.keys.status, value: "done" },
        ],
        destination: routes.todos.href({ status: "open" }),
        permanent: false,
      },
    ]),
};

export default config;
