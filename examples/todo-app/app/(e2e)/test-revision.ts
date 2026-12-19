import { randomUUID } from "node:crypto";

/**
 * Returns a new value each time a cached function runs. The browser tests
 * compare it across reloads to tell a cache hit from a refresh, even when
 * the data is unchanged. Your app doesn't need it.
 */
export function testRevision() {
  return randomUUID();
}
