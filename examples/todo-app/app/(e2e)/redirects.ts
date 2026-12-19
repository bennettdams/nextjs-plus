import { filters } from "../todos/filters";
import { routes } from "../routes";

/**
 * Lets the browser tests trigger a server redirect during a client navigation.
 * WebKit cannot fulfill an intercepted request with a redirect in Playwright,
 * so the tests add this header instead. Your app doesn't need it.
 */
export function testRedirects() {
  return Promise.resolve([
    {
      source: routes.todos.href(),
      has: [
        { type: "header" as const, key: "x-test-redirect", value: "open" },
        { type: "query" as const, key: filters.keys.status, value: "done" },
      ],
      destination: routes.todos.href({ status: "open" }),
      permanent: false,
    },
  ]);
}
