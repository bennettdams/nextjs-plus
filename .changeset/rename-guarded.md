---
"nextjs-plus": major
---

Rename `gated` to `guarded` in `nextjs-plus/server`. Update the import and each call, for example `guarded(requireAccess, readTodo)`. The guard still runs before every query, including cache hits.
