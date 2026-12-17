---
"nextjs-plus": minor
---

Build typed links with `route` from `nextjs-plus/routes` for pages and API
endpoints. Reuse a search definition to validate links and correct invalid
query keys. Pass page props or the Route Handler's request and context
directly to `parseSearchParams` to preserve path parameters and valid filters.

The Next.js peer range excludes 16.0.11. That release can return HTTP 500
for an encoded percent sign in a dynamic page path.
